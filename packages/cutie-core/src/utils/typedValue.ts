/**
 * The typed form values take outside core (see TypedValue), and the plain form
 * core works on: text, numbers and booleans, arrays for containers and objects
 * for records. A value's type is never worked out from either form: it comes
 * from the variable's declaration, or for a record's field from the field.
 */

import type { TypedValue } from '../types.js';
import { isNullValue } from './nullValue.js';
import { formatFloatLexical, parseFloatLexical, parseInteger, parseLexical, toValueList, trimXmlWhitespace, xmlTokens } from './typeParser.js';

/** The cardinality and base type a variable is declared with; a record has no base type */
export interface VariableType {
  cardinality: string;
  baseType: string | null;
}

/** A field of a record in its plain form, keyed by the field's name. A NULL field is null. */
export interface RecordField {
  baseType: string;
  value: unknown;
}

interface BaseTypeFormat {
  /** What typeof gives for the plain form of a value of the base type */
  plain: 'boolean' | 'number' | 'string';
  /** A value of the plain form as JSON data. Only a value of the base type gives JSON that decode accepts. */
  encode(value: unknown): unknown;
  /** The value JSON data holds, or null when it isn't one of the base type */
  decode(json: unknown): unknown;
}

const BASE_TYPES = new Map<string | null, BaseTypeFormat>([
  ['boolean', { plain: 'boolean', encode: asIs, decode: (json) => (typeof json === 'boolean' ? json : null) }],
  ['integer', { plain: 'number', encode: encodeNumber, decode: decodeInteger }],
  ['float', { plain: 'number', encode: encodeNumber, decode: decodeFloat }],
  ['duration', { plain: 'number', encode: encodeDuration, decode: decodeDuration }],
  ['string', { plain: 'string', encode: asIs, decode: decodeText('string') }],
  ['identifier', { plain: 'string', encode: asIs, decode: decodeText('identifier') }],
  ['uri', { plain: 'string', encode: asIs, decode: decodeText('uri') }],
  ['pair', { plain: 'string', encode: (value) => String(value).split(' '), decode: decodePair('pair') }],
  ['directedPair', { plain: 'string', encode: (value) => String(value).split(' '), decode: decodePair('directedPair') }],
  ['point', { plain: 'string', encode: (value) => String(value).split(' ').map((part) => parseInteger(part)), decode: decodePoint }],
]);

/**
 * Whether text names a QTI 3 base type (Information Model Table 8.13): those
 * above, and file, whose values aren't supported
 */
export function isBaseType(text: string | null): text is string {
  return BASE_TYPES.has(text) || text === 'file';
}

function asIs(value: unknown): unknown {
  return value;
}

function encodeNumber(value: unknown): unknown {
  return typeof value === 'number' && !Number.isFinite(value) ? formatFloatLexical(value) : value;
}

/**
 * An integer is a JSON number, or text in XSD lexical form (QTI 3 Information
 * Model Table 8.13), so "150" but not "150.0". It can be INF or -INF, which is
 * what rounding or truncating one gives (§2.11.3.37, §2.11.3.38), but never NaN.
 */
function decodeInteger(json: unknown): number | null {
  if (typeof json === 'string') return isPadded(json) ? null : parseInteger(json) ?? (json === 'INF' || json === '-INF' ? decodeFloat(json) : null);
  return Number.isInteger(json) ? decodeFloat(json) : null;
}

/** A float is a JSON number, or text in XSD lexical form such as "2.50", with no whitespace around it */
function decodeFloat(json: unknown): number | null {
  if (typeof json === 'string') return isPadded(json) ? null : parseFloatLexical(json);
  return typeof json === 'number' && Number.isFinite(json) ? json : null;
}

/** Whether text has whitespace around it, which the strict parsers would trim off */
function isPadded(text: string): boolean {
  return trimXmlWhitespace(text) !== text;
}

function decodeNonFinite(json: unknown): number | null {
  return json === 'INF' || json === '-INF' || json === 'NaN' ? parseFloatLexical(json) : null;
}

/**
 * A duration is an xs:double of seconds (QTI 3 Information Model Table 8.13), but
 * Appendix C writes it as an ISO 8601 duration
 */
function encodeDuration(value: unknown): unknown {
  if (typeof value !== 'number' || !Number.isFinite(value)) return encodeNumber(value);
  return `${value < 0 ? '-' : ''}PT${plainDecimal(Math.abs(value))}S`;
}

/** A finite number of 0 or more without an exponent, which ISO 8601 doesn't have */
function plainDecimal(value: number): string {
  const [mantissa, exponent] = String(value).split('e');
  if (exponent === undefined) return mantissa;

  const [whole, fraction = ''] = mantissa.split('.');
  const digits = whole + fraction;
  const point = whole.length + Number(exponent);
  return point > 0 ? digits.padEnd(point, '0') : `0.${'0'.repeat(-point)}${digits}`;
}

/**
 * An ISO 8601 duration, with a sign as in xs:duration. Years and months aren't a fixed number of
 * seconds, so a duration holding them isn't accepted. Weeks aren't either: xs:duration has none.
 */
const ISO_DURATION = /^(-?)P(?:(\d+)D)?(?:T(?=\d)(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/;

function decodeDuration(json: unknown): number | null {
  if (typeof json !== 'string') return null;
  const [, sign, ...parts] = ISO_DURATION.exec(json) ?? [];
  if (!parts.some((part) => part !== undefined)) return decodeNonFinite(json);
  const [days, hours, minutes, seconds] = parts.map((part) => Number(part ?? 0));
  const total = ((days * 24 + hours) * 60 + minutes) * 60 + seconds;
  return sign ? -total : total;
}

function decodeText(baseType: string): BaseTypeFormat['decode'] {
  return (json) => (typeof json === 'string' ? parseLexical(json, baseType) : null);
}

function decodePair(baseType: string): BaseTypeFormat['decode'] {
  const isIdentifier = (json: unknown) => typeof json === 'string' && xmlTokens(json).length === 1;
  return (json) => (Array.isArray(json) && json.length === 2 && json.every(isIdentifier)
    ? parseLexical(json.join(' '), baseType)
    : null);
}

function decodePoint(json: unknown): string | null {
  return Array.isArray(json) && json.length === 2 && json.every(Number.isInteger) ? json.join(' ') : null;
}

/**
 * A plain value in its typed form. Throws TypedValueError for a value that isn't
 * in the plain form of its base type: text for a number, a number for a record.
 * Beyond that it doesn't check that the value is one of the type: decodeValue
 * refuses what this gives for one that isn't. Types that share a plain form,
 * such as pair and directedPair, can't be told apart.
 */
export function encodeValue(value: unknown, { cardinality, baseType }: VariableType): TypedValue {
  const key = typedKey(cardinality);
  return { [key]: isNullValue(value) ? null : encodeContent(value, key, baseType) } as unknown as TypedValue;
}

function encodeContent(value: unknown, key: TypedKey, baseType: string | null): unknown {
  switch (key) {
    case 'record':
      if (typeof value !== 'object' || Array.isArray(value)) throw new TypedValueError(`${showValue(value)} isn't a valid record`);
      return Object.entries(value as Record<string, RecordField | null>).map(([name, field]) => ({
        name,
        base: isNullValue(field?.value) ? null : encodeSingle(field?.value, field?.baseType ?? null),
      }));
    case 'list':
      return {
        [String(baseType)]: Array.isArray(value)
          ? toValueList(value).map((member) => encodeMember(member, baseType))
          : value,
      };
    case 'base':
      return encodeSingle(value, baseType);
  }
}

function encodeSingle(value: unknown, baseType: string | null): unknown {
  return { [String(baseType)]: encodeMember(value, baseType) };
}

/** Throws TypedValueError for a value that isn't in the plain form of the base type */
function encodeMember(value: unknown, baseType: string | null): unknown {
  const format = BASE_TYPES.get(baseType);
  if (format === undefined) return undefined;
  if (typeof value !== format.plain) throw new TypedValueError(`${showValue(value)} isn't a valid ${baseType}`);
  return format.encode(value);
}

function showValue(value: unknown): string {
  return typeof value === 'number' ? formatFloatLexical(value) : JSON.stringify(value);
}

/**
 * A typed value in its plain form. Throws TypedValueError when it doesn't have
 * the given type, or holds something that isn't a value of it. Empty strings
 * and containers "are always treated as NULL values" (QTI 3 Information Model
 * §2.2.2). Leaving a container's empty strings out is Cutie's reading of that:
 * no container in core holds NULL.
 *
 * @param typed - Data from outside core, so nothing about its shape is assumed
 */
export function decodeValue(typed: unknown, { cardinality, baseType }: VariableType): unknown {
  const key = typedKey(cardinality);
  const content = onlyMember(typed, key);
  if (content === undefined) throw new TypedValueError(`expected a value of ${cardinality} cardinality, as {"${key}": ...}`);
  if (content === null) return null;

  const value = decodeContent(content, key, { cardinality, baseType });
  return isNullValue(value) ? null : value;
}

function decodeContent(content: unknown, key: TypedKey, { cardinality, baseType }: VariableType): unknown {
  if (key === 'record') return decodeRecord(content);
  const json = baseTypeMember(content, baseType);
  if (key === 'base') return decodeMember(json, baseType);

  if (!Array.isArray(json)) throw new TypedValueError(`expected a value of ${cardinality} cardinality, as {"list": {"${baseType}": [...]}}`);
  return toValueList(json.map((member) => decodeMember(member, baseType)));
}

function decodeRecord(content: unknown): Record<string, RecordField | null> {
  if (!Array.isArray(content)) throw new TypedValueError('expected an array of fields');

  const fields = content.map((field): [string, RecordField | null] => {
    const { name, base, ...others } = Object(field) as Record<string, unknown>;
    if (typeof name !== 'string' || base === undefined || Object.keys(others).length > 0) {
      throw new TypedValueError('expected each field as {"name": ..., "base": ...}');
    }
    if (base === null) return [name, null];

    const baseType = Object.keys(Object(base))[0] ?? null;
    const value = decodeMember(baseTypeMember(base, baseType), baseType);
    return [name, isNullValue(value) ? null : { baseType: String(baseType), value }];
  });

  const record = Object.fromEntries(fields);
  if (Object.keys(record).length < fields.length) throw new TypedValueError('expected each field once');
  return record;
}

/** The JSON data written under a base type, in `{ "float": 2.5 }` form */
function baseTypeMember(content: unknown, baseType: string | null): unknown {
  if (!BASE_TYPES.has(baseType)) throw new TypedValueError(`values of base type ${baseType} aren't supported`);
  const json = onlyMember(content, String(baseType));
  if (json === undefined) throw new TypedValueError(`expected a value of base type ${baseType}, as {"${baseType}": ...}`);
  return json;
}

function decodeMember(json: unknown, baseType: string | null): unknown {
  const value = BASE_TYPES.get(baseType)?.decode(json) ?? null;
  if (value === null) {
    throw new TypedValueError(`${showValue(json)} isn't a valid ${baseType}`);
  }
  return value;
}

/** The value of an object's only member, or undefined when it isn't an object with just the named one */
function onlyMember(json: unknown, name: string): unknown {
  const entries = Object.entries(Object(json) as object);
  return entries.length === 1 && entries[0][0] === name ? entries[0][1] : undefined;
}

/**
 * The text of each value of a number in a typed value that decodeValue has
 * accepted, as the learner entered it: the text itself when it was submitted
 * as text, otherwise the number's canonical lexical text (see formatFloatLexical).
 * Null for any other type, whose plain value is its text.
 */
export function submittedNumberTexts(typed: unknown, { cardinality, baseType }: VariableType): string[] | null {
  const key = typedKey(cardinality);
  if (key === 'record' || (baseType !== 'integer' && baseType !== 'float')) return null;
  const content = onlyMember(onlyMember(typed, key), baseType);
  const members = key === 'list' ? content : [content];
  if (!Array.isArray(members)) return [];
  return members.flatMap((member) => (typeof member === 'string' ? [member] : typeof member === 'number' ? [formatFloatLexical(member)] : []));
}

type TypedKey = 'base' | 'list' | 'record';

/** The member a TypedValue of a cardinality holds its value in */
function typedKey(cardinality: string): TypedKey {
  switch (cardinality) {
    case 'multiple':
    case 'ordered':
      return 'list';
    case 'record':
      return 'record';
    default:
      return 'base';
  }
}

/** Thrown when a typed value doesn't have the expected type, or isn't a value of it */
export class TypedValueError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TypedValueError';
  }
}
