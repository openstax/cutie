/**
 * Arithmetic operators
 */

import { getChildElements } from '../../utils/dom.js';
import { isNullValue } from '../../utils/nullValue.js';
import { evaluateOperands, requireNumbers } from './operands.js';
import type { SubEvaluate } from './types.js';

/**
 * Collect the values of an operator's sub-expressions, which may have single,
 * multiple or ordered cardinality, flattening containers into their members.
 * Returns null when any sub-expression is NULL (including an empty container),
 * since the operator's result is then NULL. Each operator checks the types of
 * the values itself.
 */
function collectFlattenedOperands(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): unknown[] | null {
  const values: unknown[] = [];

  for (const child of getChildElements(element)) {
    const value = subEvaluate(child, itemDoc, variables);
    if (isNullValue(value)) {
      return null;
    }
    values.push(...(Array.isArray(value) ? value : [value]));
  }

  return values;
}

/**
 * Evaluate qti-sum element. NULL if any sub-expression is NULL (QTI 3
 * Information Model §2.11.3.40). Booleans count as 1 or 0, an extension for
 * counting matches.
 */
export function evaluateSum(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): number | null {
  const values = collectFlattenedOperands(element, itemDoc, variables, subEvaluate);
  if (values === null) return null;

  let sum = 0;
  for (const value of values) {
    if (typeof value === 'boolean') {
      sum += value ? 1 : 0;
    } else if (typeof value === 'number') {
      sum += value;
    } else {
      throw new Error(`Expected number value in <qti-sum>, got ${typeof value}`);
    }
  }
  return sum;
}

/**
 * Evaluate qti-product element. NULL if any sub-expression is NULL (QTI 3
 * Information Model §2.11.3.16).
 */
export function evaluateProduct(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): number | null {
  const values = collectFlattenedOperands(element, itemDoc, variables, subEvaluate);
  if (values === null) return null;

  let product = 1;
  for (const value of values) {
    if (typeof value !== 'number') {
      throw new Error(`Expected number value in <qti-product>, got ${typeof value}`);
    }
    product *= value;
  }
  return product;
}

/**
 * The numeric operands of qti-min / qti-max. Null when any sub-expression is
 * NULL or not numeric, or there are none, since the operator's result is then
 * NULL (QTI 3 Information Model §2.11.3.13, §2.11.3.14).
 */
function collectNumericOperands(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): number[] | null {
  const values = collectFlattenedOperands(element, itemDoc, variables, subEvaluate);
  if (values === null || values.length === 0) return null;
  return values.every((value): value is number => typeof value === 'number') ? values : null;
}

/**
 * Evaluate qti-min element
 */
export function evaluateMin(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): number | null {
  const numbers = collectNumericOperands(element, itemDoc, variables, subEvaluate);
  return numbers === null ? null : Math.min(...numbers);
}

/**
 * Evaluate qti-max element
 */
export function evaluateMax(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): number | null {
  const numbers = collectNumericOperands(element, itemDoc, variables, subEvaluate);
  return numbers === null ? null : Math.max(...numbers);
}

/**
 * Evaluate qti-subtract element
 */
export function evaluateSubtract(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): number | null {
  const operands = evaluateOperands(element, itemDoc, variables, subEvaluate, 2);
  if (operands.some(isNullValue)) return null;
  const [a, b] = requireNumbers(element, operands);
  return a - b;
}

/**
 * Evaluate qti-divide element
 */
export function evaluateDivide(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): number | null {
  const operands = evaluateOperands(element, itemDoc, variables, subEvaluate, 2);
  if (operands.some(isNullValue)) return null;
  const [a, b] = requireNumbers(element, operands);

  if (b === 0) {
    throw new Error('Division by zero in <qti-divide>');
  }

  return a / b;
}

/**
 * Evaluate qti-integer-divide element
 */
export function evaluateIntegerDivide(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): number | null {
  const operands = evaluateOperands(element, itemDoc, variables, subEvaluate, 2);
  if (operands.some(isNullValue)) return null;
  const [a, b] = requireNumbers(element, operands);

  if (b === 0) {
    throw new Error('Division by zero in <qti-integer-divide>');
  }

  return Math.floor(a / b);
}

/**
 * Evaluate qti-integer-modulus element: x - z*y, where z is x and y's
 * qti-integer-divide (rounded down), so the result takes the divisor's sign
 * (QTI 3 Information Model §2.11.3.25)
 */
export function evaluateIntegerModulus(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): number | null {
  const operands = evaluateOperands(element, itemDoc, variables, subEvaluate, 2);
  if (operands.some(isNullValue)) return null;
  const [a, b] = requireNumbers(element, operands);

  if (b === 0) {
    throw new Error('Division by zero in <qti-integer-modulus>');
  }

  return a - Math.floor(a / b) * b;
}

/**
 * Evaluate qti-truncate element
 */
export function evaluateTruncate(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): number | null {
  const operands = evaluateOperands(element, itemDoc, variables, subEvaluate, 1);
  if (operands.some(isNullValue)) return null;
  const [value] = requireNumbers(element, operands);
  return Math.trunc(value);
}

/**
 * Evaluate qti-round element
 */
export function evaluateRound(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): number | null {
  const operands = evaluateOperands(element, itemDoc, variables, subEvaluate, 1);
  if (operands.some(isNullValue)) return null;
  const [value] = requireNumbers(element, operands);
  return Math.round(value);
}

/**
 * Evaluate qti-power element
 */
export function evaluatePower(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): number | null {
  const operands = evaluateOperands(element, itemDoc, variables, subEvaluate, 2);
  if (operands.some(isNullValue)) return null;
  const [base, exponent] = requireNumbers(element, operands);
  return Math.pow(base, exponent);
}
