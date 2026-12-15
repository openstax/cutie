/**
 * Comparison operators
 */

import { deepEqual, deepEqualUnordered } from '../../utils/equality.js';
import { isNullValue } from '../../utils/nullValue.js';
import { getFormulaMode } from '../responseDeclarations.js';
import { operandsCardinality } from './cardinality.js';
import { compareMathExpressions, type MathComparisonMode } from './math.js';
import { evaluateOperands, operandElements, requireNumbers } from './operands.js';
import type { SubEvaluate } from './types.js';

/**
 * The comparison mode of the first qti-variable or qti-correct operand that
 * names a formula response; null when none does
 */
function operandsFormulaMode(operands: Element[], itemDoc: Document): MathComparisonMode | null {
  for (const operand of operands) {
    if (operand.localName === 'qti-variable' || operand.localName === 'qti-correct') {
      const mode = getFormulaMode(itemDoc, operand.getAttribute('identifier') ?? '');
      if (mode) return mode;
    }
  }
  return null;
}

/**
 * Evaluate qti-lt (less than) element
 */
export function evaluateLessThan(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): boolean | null {
  const operands = evaluateOperands(element, itemDoc, variables, subEvaluate, 2);
  if (operands.some(isNullValue)) return null;
  const [a, b] = requireNumbers(element, operands);
  return a < b;
}

/**
 * Evaluate qti-gt (greater than) element
 */
export function evaluateGreaterThan(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): boolean | null {
  const operands = evaluateOperands(element, itemDoc, variables, subEvaluate, 2);
  if (operands.some(isNullValue)) return null;
  const [a, b] = requireNumbers(element, operands);
  return a > b;
}

/**
 * Evaluate qti-lte (less than or equal) element
 */
export function evaluateLessThanOrEqual(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): boolean | null {
  const operands = evaluateOperands(element, itemDoc, variables, subEvaluate, 2);
  if (operands.some(isNullValue)) return null;
  const [a, b] = requireNumbers(element, operands);
  return a <= b;
}

/**
 * Evaluate qti-gte (greater than or equal) element
 */
export function evaluateGreaterThanOrEqual(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): boolean | null {
  const operands = evaluateOperands(element, itemDoc, variables, subEvaluate, 2);
  if (operands.some(isNullValue)) return null;
  const [a, b] = requireNumbers(element, operands);
  return a >= b;
}

/**
 * Evaluate qti-equal element: NULL if either sub-expression is NULL
 */
export function evaluateEqual(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): boolean | null {
  const operands = evaluateOperands(element, itemDoc, variables, subEvaluate, 2);
  if (operands.some(isNullValue)) return null;
  const [a, b] = operands;

  // For numeric values, use numeric comparison
  if (typeof a === 'number' && typeof b === 'number') {
    const tolerance = element.getAttribute('tolerance-mode');
    if (tolerance === 'exact' || !tolerance) {
      return a === b;
    }
    // TODO: Implement other tolerance modes (absolute, relative)
    return a === b;
  }

  // For other types, use deep equality
  return deepEqual(a, b);
}

/**
 * Evaluate qti-match element: NULL if either sub-expression is NULL
 *
 * Per QTI 3 Information Model §2.11.3.28 the result is true when both
 * sub-expressions represent the same value. Multiple containers are equal
 * whatever their order, ordered ones only in the same order (§8.16). The
 * cardinality comes from each operand's markup and declarations; a container
 * whose cardinality can't be told takes the other operand's, and is compared in
 * order when neither can be told.
 *
 * Cutie extension: when either operand is a qti-variable or qti-correct naming a
 * formula response (data-response-type="formula"), the values are compared as
 * math by Compute Engine, using its data-comparison-mode (the first operand's
 * when both name one). This assumes single values: a container is compared as
 * one comma-joined string.
 */
export function evaluateMatch(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): boolean | null {
  const operands = operandElements(element, 2);
  const values = operands.map((operand) => subEvaluate(operand, itemDoc, variables));
  if (values.some(isNullValue)) return null;

  const formulaMode = operandsFormulaMode(operands, itemDoc);
  if (formulaMode) {
    return compareMathExpressions(String(values[0]), String(values[1]), formulaMode);
  }

  if (operandsCardinality(element, operands, itemDoc) === 'multiple') {
    return deepEqualUnordered(values[0], values[1]);
  }

  return deepEqual(values[0], values[1]);
}
