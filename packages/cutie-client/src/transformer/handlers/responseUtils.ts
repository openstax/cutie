/**
 * Utility functions for working with QTI response declarations
 */

import type { BaseTypeValues, TypedValue } from '../types.js';

/** Value containers a response declaration can hold, each wrapping qti-value children */
type DeclarationValueContainer = 'qti-default-value' | 'qti-correct-response';

function getResponseDeclaration(doc: Document | null, responseIdentifier: string): Element | null {
  return doc?.querySelector(`qti-response-declaration[identifier="${responseIdentifier}"]`) ?? null;
}

/** Whether a response of this cardinality holds a list of values */
function isContainer(cardinality: string): boolean {
  return cardinality === 'multiple' || cardinality === 'ordered';
}

/**
 * Reads the values held by one value container (qti-default-value or
 * qti-correct-response) of a response declaration.
 *
 * @param doc - The document containing the response declaration
 * @param responseIdentifier - The identifier of the response declaration
 * @param containerTag - Which value container to read
 * @returns Single value string, array of strings for multiple/ordered cardinality,
 *   or null if the declaration or container is absent or holds no values
 */
function getDeclarationValue(
  doc: Document | null,
  responseIdentifier: string,
  containerTag: DeclarationValueContainer
): string | string[] | null {
  const valueContainer = getResponseDeclaration(doc, responseIdentifier)?.querySelector(containerTag);
  if (!valueContainer) return null;

  const valueElements = valueContainer.querySelectorAll('qti-value');
  if (valueElements.length === 0) return null;

  const values = Array.from(valueElements).map((el) => el.textContent ?? '');

  return isContainer(getResponseCardinality(doc, responseIdentifier)) ? values : values[0] ?? null;
}

/**
 * Extracts default value(s) from a response declaration.
 * Looks for qti-default-value > qti-value elements and returns the values.
 *
 * @param doc - The document containing the response declaration
 * @param responseIdentifier - The identifier of the response declaration
 * @returns Single value string, array of strings for multiple cardinality, or null if no default
 */
export function getDefaultValue(
  doc: Document | null,
  responseIdentifier: string
): string | string[] | null {
  return getDeclarationValue(doc, responseIdentifier, 'qti-default-value');
}

/**
 * Extracts the correct response from a response declaration.
 * cutie-core only includes qti-correct-response in the template once an
 * attempt is finished and the delivery options allow showing it.
 *
 * @param doc - The document containing the response declaration
 * @param responseIdentifier - The identifier of the response declaration
 * @returns Single value string, array of strings for multiple cardinality, or null if absent
 */
export function getCorrectResponse(
  doc: Document | null,
  responseIdentifier: string
): string | string[] | null {
  return getDeclarationValue(doc, responseIdentifier, 'qti-correct-response');
}

/**
 * Reads the cardinality of a response declaration, defaulting to 'single' when
 * the declaration or its attribute is absent, as cutie-core does.
 */
export function getResponseCardinality(doc: Document | null, responseIdentifier: string): string {
  return getResponseDeclaration(doc, responseIdentifier)?.getAttribute('cardinality') || 'single';
}

function getResponseBaseType(doc: Document | null, responseIdentifier: string): string | null {
  return getResponseDeclaration(doc, responseIdentifier)?.getAttribute('base-type') ?? null;
}

/**
 * An interaction's values as its response declaration types them, for
 * submission: a list for multiple or ordered cardinality, otherwise one value.
 * No values is NULL, the only value sent for a record.
 *
 * It never drops a value, so cutie-core rejects what doesn't fit rather than the
 * client hiding it: several values for a single response, which only an invalid
 * item allows, stay a list, and a numeric response with text that isn't a number
 * is sent as text.
 *
 * A number is sent as the text the learner entered, in XSD lexical form, so
 * cutie-core can check it against the interaction's pattern-mask (see
 * numberText).
 */
export function typedResponse(doc: Document | null, responseIdentifier: string, values: string[]): TypedValue {
  const baseType = getResponseBaseType(doc, responseIdentifier);
  const cardinality = getResponseCardinality(doc, responseIdentifier);
  if (cardinality === 'record' && values.length === 0) return { record: null };
  const isList = isContainer(cardinality) || values.length > 1;

  switch (baseType) {
    case 'integer':
    case 'float': {
      const numbers = values.map((text) => numberText(text, baseType));
      return numbers.includes(null) ? typed(isList, 'string', values) : typed(isList, baseType, numbers);
    }
    case 'pair':
    case 'directedPair':
      return typed(isList, baseType, values.map((pair) => pair.split(' ')));
    case 'identifier':
      return typed(isList, baseType, values);
    default:
      // A type no interaction collects is sent as the text it is, for cutie-core to reject
      return typed(isList, 'string', values);
  }
}

/**
 * The response for the text a learner typed into a field, where none or an empty
 * string is no value. Text that isn't a number, for a numeric response, is NULL
 * too: the learner may still be typing it, and the interaction reports it as
 * invalid (see numberConstraint).
 */
export function typedFieldResponse(doc: Document | null, responseIdentifier: string, text: string | null): TypedValue {
  const isNumber = numberConstraint(doc, responseIdentifier)?.isMet(text ?? '') ?? true;
  return typedResponse(doc, responseIdentifier, text === null || text === '' || !isNumber ? [] : [text]);
}

function typed(isList: boolean, baseType: keyof BaseTypeValues, values: unknown[]): TypedValue {
  const key = isList ? 'list' : 'base';
  if (values.length === 0) return { [key]: null } as TypedValue;
  return { [key]: { [baseType]: isList ? values : values[0] } } as TypedValue;
}

const DECIMAL_NUMBER = /^[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/i;

/**
 * The number a learner typed, or null when the text isn't one. For an integer
 * response any way of writing a whole number is accepted, such as 150.0, as a
 * number input's own step check does.
 */
function parseNumber(text: string, baseType: 'integer' | 'float'): number | null {
  const number = DECIMAL_NUMBER.test(text) ? Number(text) : NaN;
  return Number.isFinite(number) && (baseType === 'float' || Number.isInteger(number)) ? number : null;
}

/**
 * The text of a number a learner typed in XSD lexical form, or null when it
 * isn't one. It is sent as entered, but an integer written as another number,
 * such as 150.0 or 1e3, is written as 150 or 1000: the client accepts that, but
 * cutie-core doesn't.
 */
function numberText(text: string, baseType: 'integer' | 'float'): string | null {
  const number = parseNumber(text, baseType);
  if (number === null) return null;
  if (baseType === 'float') return text;
  return /^[+-]?\d+$/.test(text) ? text : BigInt(number).toString();
}

/** What a typed entry for a numeric response has to be */
export interface NumberConstraint {
  baseType: 'integer' | 'float';
  /** What to tell the learner */
  text: string;
  /** Whether trimmed text is such a number, or blank */
  isMet: (text: string) => boolean;
  /**
   * The text submitted for trimmed text (see typedResponse), which a pattern-mask
   * is checked against, as cutie-core checks it: 150.0 is 150 for an integer.
   * Text that isn't a number is itself.
   */
  submittedText: (text: string) => string;
}

/** The constraint a response's base type puts on typed text, or null when it isn't numeric */
export function numberConstraint(doc: Document | null, responseIdentifier: string): NumberConstraint | null {
  const baseType = getResponseBaseType(doc, responseIdentifier);
  if (baseType !== 'integer' && baseType !== 'float') return null;
  return {
    baseType,
    text: baseType === 'integer' ? 'Enter a whole number.' : 'Enter a number.',
    isMet: (text) => text === '' || parseNumber(text, baseType) !== null,
    submittedText: (text) => numberText(text, baseType) ?? text,
  };
}

/**
 * Normalizes a declaration value to an array of values (empty when null).
 */
export function toValueList(value: string | string[] | null): string[] {
  if (value === null) return [];
  return Array.isArray(value) ? value : [value];
}
