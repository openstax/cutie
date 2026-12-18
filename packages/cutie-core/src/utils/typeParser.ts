import { elementPath } from './elementPath.js';
import { isNullValue } from './nullValue.js';

/**
 * XML whitespace (XML 1.0 production S): space, tab, carriage return and line
 * feed. Unlike JS `\s`, it leaves out characters such as no-break space, which
 * can't appear in an NCName either, so text holding one isn't an identifier.
 */
const XML_WHITESPACE_RUN = /[ \t\r\n]+/;
const XML_WHITESPACE = ' \t\r\n';

/**
 * Text with XML whitespace padding removed (see XML_WHITESPACE_RUN). It scans
 * in from each end because a pattern for trailing whitespace takes quadratic
 * time on a long run of it inside the text, which a submission can hold.
 */
export function trimXmlWhitespace(text: string): string {
  let start = 0;
  let end = text.length;
  while (start < end && XML_WHITESPACE.includes(text[start])) start++;
  while (end > start && XML_WHITESPACE.includes(text[end - 1])) end--;
  return text.slice(start, end);
}

/**
 * The tokens in text separated by XML whitespace (see XML_WHITESPACE_RUN), as
 * in an xs:list. Text that is empty or all whitespace has none.
 */
export function xmlTokens(text: string): string[] {
  const trimmed = trimXmlWhitespace(text);
  return trimmed ? trimmed.split(XML_WHITESPACE_RUN) : [];
}

/**
 * A pair or directedPair's two identifiers, in their written order, or null
 * unless the text holds exactly two. Identifiers are NCNames, which never
 * contain whitespace, so a pair written as text is two tokens separated by XML
 * whitespace (see XML_WHITESPACE_RUN). Padding and runs of whitespace between
 * them are accepted.
 */
function pairTokens(text: string): [string, string] | null {
  const tokens = xmlTokens(text);
  return tokens.length === 2 ? (tokens as [string, string]) : null;
}

/**
 * Split a directedPair into its source and target identifiers: "source
 * target", which for a gap match is "choice gap". A directedPair is "a pair of
 * identifiers corresponding to a directed association between two objects.
 * The two identifiers correspond to the source and destination objects" (QTI 3
 * Information Model, BaseTypeEnum, Table 8.13), and identifiers are
 * whitespace-free NCNames, so the text must hold exactly two tokens. Returns
 * null when it doesn't: the value isn't a directedPair.
 */
export function splitDirectedPair(text: string): { source: string; target: string } | null {
  const tokens = pairTokens(text);
  return tokens ? { source: tokens[0], target: tokens[1] } : null;
}

/**
 * Text as a value of a base type, or null when it isn't one. Each type has one
 * lexical form, with XML whitespace padding allowed:
 * - boolean: true, false, 1 or 0 (XSD 1.0 Part 2 §3.2.2)
 * - integer: an XSD integer, and float and duration: an XSD double
 * - identifier: the text without its padding, which isn't part of an NCName
 * - pair, directedPair and point: canonical text, two identifiers or integers
 *   joined by one space. A pair is unordered ("A B" is "B A"), so its
 *   identifiers are sorted.
 * - any other type, string included: the text as it is
 */
export function parseLexical(text: string, baseType: string): string | number | boolean | null {
  switch (baseType) {
    case 'boolean':
      return parseBoolean(text);
    case 'integer':
      return parseInteger(text);
    case 'float':
    case 'duration':
      return parseFloatLexical(text);
    case 'identifier':
      return trimXmlWhitespace(text);
    case 'pair':
      return pairTokens(text)?.sort().join(' ') ?? null;
    case 'directedPair':
      return pairTokens(text)?.join(' ') ?? null;
    case 'point':
      return parsePoint(text);
    default:
      return text;
  }
}

/** Text as an XSD boolean, or null */
export function parseBoolean(text: string): boolean | null {
  const trimmed = trimXmlWhitespace(text);
  if (trimmed === 'true' || trimmed === '1') return true;
  return trimmed === 'false' || trimmed === '0' ? false : null;
}

/** Text as a point, two integers separated by XML whitespace, in canonical form "x y", or null */
function parsePoint(text: string): string | null {
  const coordinates = xmlTokens(text).map(parseInteger);
  return coordinates.length === 2 && !coordinates.includes(null) ? coordinates.join(' ') : null;
}

/**
 * Text in the form values are compared in: identifiers, pairs, directedPairs and
 * points as parseLexical writes them, trimmed when they aren't a value of their
 * type, and other types unchanged. Never throws, so it suits the authored
 * defaults sent to the client.
 */
export function canonicalValue(text: string, baseType: string): string {
  switch (baseType) {
    case 'identifier':
    case 'pair':
    case 'directedPair':
    case 'point':
      return String(parseLexical(text, baseType) ?? text.trim());
    default:
      return text;
  }
}

/**
 * A variable's value as the list of its values, as stored: one for a single
 * value, none for NULL, and a container's members, leaving out NULL ones.
 * Empty strings and empty containers are NULL (QTI 3 Information Model
 * §2.2.2), so a blank answer holds no values.
 */
export function toValueList(value: unknown): unknown[] {
  return (Array.isArray(value) ? value : [value]).filter((member) => !isNullValue(member));
}

/** A variable's values as strings (see toValueList) */
export function toStringList(value: unknown): string[] {
  return toValueList(value).map(String);
}

/**
 * A decimal number, optionally signed and with an exponent: the numeral part of
 * an XSD float or double (so not hex, binary, octal or Infinity). Each digit can
 * match in only one place, so long malformed text is rejected in linear time.
 */
const DECIMAL_NUMBER = /^[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/i;

/**
 * The special values of an XSD float or double (XSD 1.0 Part 2 §3.2.4.1,
 * §3.2.5.1), which are case-sensitive. +INF is deliberate leniency borrowed
 * from XSD 1.1.
 */
const SPECIAL_FLOATS: Record<string, number> = { INF: Infinity, '+INF': Infinity, '-INF': -Infinity, NaN: NaN };

/**
 * Parse text in the lexical space of an XSD float or double (QTI 3 BaseTypeEnum
 * float, and duration, which is an xsd:double): a decimal number, optionally
 * signed and with an exponent, or INF, -INF or NaN, padded with XML whitespace.
 * Returns null for anything else, including empty text. Like XSD 1.1 (and
 * unlike 1.0), it also accepts +INF and reads out-of-range numerals as ±INF.
 */
export function parseFloatLexical(text: string): number | null {
  const trimmed = trimXmlWhitespace(text);
  if (Object.prototype.hasOwnProperty.call(SPECIAL_FLOATS, trimmed)) return SPECIAL_FLOATS[trimmed];
  return DECIMAL_NUMBER.test(trimmed) ? Number(trimmed) : null;
}

/**
 * Write a number in XSD float lexical form, which parseFloatLexical reads back:
 * INF, -INF, NaN, or its numeral
 */
export function formatFloatLexical(value: number): string {
  if (Number.isNaN(value)) return 'NaN';
  if (value === Infinity) return 'INF';
  if (value === -Infinity) return '-INF';
  return String(value);
}

/**
 * Write a value as text, the inverse of parseValue: a number in XSD float
 * lexical form (see formatFloatLexical), anything else as String gives it. A
 * container's members are comma-joined, NULL ones as empty text.
 */
export function formatValue(value: unknown): string {
  if (typeof value === 'number') return formatFloatLexical(value);
  if (Array.isArray(value)) return value.map((member) => (member ?? null) === null ? '' : formatValue(member)).join(',');
  return String(value);
}

/** A value as a finite number, or null for anything else, including INF, -INF and NaN */
export function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * The number, or throws naming what it is when it isn't finite: JSON can't hold
 * a score that isn't, and no score can be scaled by a maximum that isn't
 */
export function requireFinite(value: number, name: string): number {
  if (!Number.isFinite(value)) throw new Error(`${name} must be a finite number, got ${formatFloatLexical(value)}`);
  return value;
}

/**
 * Parse text as a finite decimal number, or return null for anything else
 * (including empty or whitespace-only text)
 */
export function parseNumber(text: string): number | null {
  return finiteNumber(parseFloatLexical(text));
}

/**
 * Parse a float or integer qti-base-value, or return null if the element isn't
 * one, or doesn't hold a finite value of its type. Never throws.
 */
export function parseNumericBaseValue(element: Element): number | null {
  if (element.localName !== 'qti-base-value') return null;
  const baseType = element.getAttribute('base-type');
  if (baseType !== 'float' && baseType !== 'integer') return null;
  return finiteNumber(parseLexical(element.textContent ?? '', baseType));
}

/** Whether text of a base type is NULL: empty text of any type but string */
export function isNullText(text: string, baseType: string): boolean {
  return baseType !== 'string' && trimXmlWhitespace(text) === '';
}

/**
 * Whether authored text is NULL or a value of its base type, so that parseValue
 * reads it without throwing
 */
export function isReadableValue(text: string, baseType: string): boolean {
  return isNullText(text, baseType) || parseLexical(text, baseType) !== null;
}

/**
 * Parse an authored value (a qti-value or qti-base-value, or a map-key other
 * than a string's) as its base type.
 *
 * - Empty text is NULL for any type but string. QTI treats empty strings and
 *   containers as NULL (Information Model §2.2.2); applying that to the other
 *   types is our reading. It also reads back a NULL member createValueContainer
 *   wrote.
 * - Text that isn't a value of its type throws.
 * - Values that are text, such as strings and URIs, are trimmed.
 *
 * @param source - The element the text is from, for the error message
 */
export function parseValue(text: string, baseType: string, source?: Element): unknown {
  if (isNullText(text, baseType)) return null;

  const value = parseLexical(text, baseType);
  if (value !== null) return typeof value === 'string' ? value.trim() : value;

  throw new Error(`"${trimXmlWhitespace(text)}" isn't a valid ${baseType}${source ? ` (${elementPath(source)})` : ''}`);
}

/** The lexical form of an XSD integer or int: an optional sign and digits */
const XSD_INTEGER = /^[+-]?\d+$/;

/**
 * Parse text as an XSD integer (optional sign, digits, XML whitespace padding
 * allowed), or return null for anything else
 */
export function parseInteger(text: string): number | null {
  const trimmed = trimXmlWhitespace(text);
  return XSD_INTEGER.test(trimmed) ? Number(trimmed) : null;
}
