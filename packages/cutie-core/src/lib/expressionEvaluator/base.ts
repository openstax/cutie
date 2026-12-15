/**
 * Base value and variable operators
 */

import { parseInteger, parseValue, trimXmlWhitespace } from '../../utils/typeParser.js';

/**
 * Evaluate qti-base-value element
 */
export function evaluateBaseValue(element: Element): unknown {
  const baseType = element.getAttribute('base-type');
  const text = element.textContent || '';

  if (!baseType) return text;

  return parseValue(text, baseType);
}

/**
 * Evaluate qti-variable element
 */
export function evaluateVariable(element: Element, variables: Record<string, unknown>): unknown {
  const identifier = element.getAttribute('identifier');
  if (!identifier) return null;

  return variables[identifier] ?? null;
}

const MATH_CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E };

/**
 * Evaluate qti-math-constant element: pi or e, as a single float (QTI 3
 * Information Model §2.11.1.7). name is required, so any other value throws.
 */
export function evaluateMathConstant(element: Element): number {
  const name = element.getAttribute('name');
  if (name === null || !Object.prototype.hasOwnProperty.call(MATH_CONSTANTS, name)) {
    throw new Error(`<qti-math-constant> unsupported name: ${name}`);
  }
  return MATH_CONSTANTS[name];
}

/**
 * Resolve an IntOrIdentifier (Table 9.3.2) or IntegerOrVariableRef (Tables
 * 9.3.3, 7.49) attribute: an integer literal, which may have a sign, or a bare
 * variable identifier whose value is used. XML whitespace padding is ignored
 * around either. Returns null when the result isn't an integer.
 */
export function resolveIntOrIdentifier(value: string, variables: Record<string, unknown>): number | null {
  const text = trimXmlWhitespace(value);
  const resolved = parseInteger(text) ?? variables[text];
  return Number.isInteger(resolved) ? (resolved as number) : null;
}
