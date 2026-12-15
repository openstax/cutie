/**
 * Base value and variable operators
 */

import { parseFloatLexical, parseInteger, parseValue, trimXmlWhitespace } from '../../utils/typeParser.js';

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
 * The value of an attribute that is a literal or a bare variable identifier:
 * the parsed literal, else the variable's value. XML whitespace padding is
 * ignored around either. For a variable in a FloatOrVariableRef or
 * IntegerOrVariableRef that is Cutie's leniency: those take a VariableString
 * (Table 7.49), a string type, which unlike NCName keeps its whitespace.
 */
function literalOrVariable(
  value: string,
  variables: Record<string, unknown>,
  parse: (text: string) => number | null
): unknown {
  const text = trimXmlWhitespace(value);
  return parse(text) ?? variables[text];
}

/**
 * Resolve an IntOrIdentifier (Table 9.3.2) or IntegerOrVariableRef (Tables
 * 9.3.3, 7.49) attribute: an integer literal, which may have a sign, or a bare
 * variable identifier whose value is used. XML whitespace padding is ignored
 * around either. Returns null when the result isn't an integer.
 */
export function resolveIntOrIdentifier(value: string, variables: Record<string, unknown>): number | null {
  const resolved = literalOrVariable(value, variables, parseInteger);
  return Number.isInteger(resolved) ? (resolved as number) : null;
}

/**
 * Resolve a FloatOrVariableRef attribute (Table 9.3.1): an XSD double literal,
 * or a bare variable identifier whose value is used. INF and NaN are read as
 * doubles, not identifiers. XML whitespace padding is ignored around either.
 * Returns null when the result isn't a number.
 */
export function resolveFloatOrIdentifier(value: string, variables: Record<string, unknown>): number | null {
  const resolved = literalOrVariable(value, variables, parseFloatLexical);
  return typeof resolved === 'number' ? resolved : null;
}

/** Resolves an attribute's text, or gives null when it doesn't resolve */
type AttributeResolver = (value: string, variables: Record<string, unknown>) => number | null;

/**
 * Resolve a required attribute with one of the resolvers above. Throws when the
 * attribute is absent, and returns null when it is present but doesn't resolve.
 */
export function requiredAttribute(
  element: Element,
  name: string,
  resolve: AttributeResolver,
  variables: Record<string, unknown>
): number | null {
  if (!element.hasAttribute(name)) {
    throw new Error(`<${element.localName}> requires a ${name} attribute`);
  }
  return resolve(element.getAttribute(name)!, variables);
}

/**
 * Resolve an optional attribute with one of the resolvers above, or give its
 * fallback when the attribute is absent. Returns null when it is present but
 * doesn't resolve.
 */
export function optionalAttribute(
  element: Element,
  name: string,
  fallback: number,
  resolve: AttributeResolver,
  variables: Record<string, unknown>
): number | null {
  return element.hasAttribute(name) ? resolve(element.getAttribute(name)!, variables) : fallback;
}
