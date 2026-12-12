/**
 * Arithmetic operators
 */

import { getChildElements } from '../../utils/dom.js';
import { isNullValue } from '../../utils/nullValue.js';
import { evaluateOperands, requireNumbers } from './operands.js';
import type { SubEvaluate } from './types.js';

/**
 * Evaluate qti-sum element. NULL if any operand is NULL (QTI 3 Information
 * Model §2.11.3.40). Booleans count as 1 or 0, an extension for counting matches.
 */
export function evaluateSum(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): number | null {
  let sum = 0;

  for (const child of getChildElements(element)) {
    const value = subEvaluate(child, itemDoc, variables);
    if (isNullValue(value)) {
      return null;
    }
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
 * Evaluate qti-product element. NULL if any operand is NULL (QTI 3
 * Information Model §2.11.3.16).
 */
export function evaluateProduct(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): number | null {
  let product = 1;

  for (const child of getChildElements(element)) {
    const value = subEvaluate(child, itemDoc, variables);
    if (isNullValue(value)) {
      return null;
    }
    if (typeof value !== 'number') {
      throw new Error(`Expected number value in <qti-product>, got ${typeof value}`);
    }
    product *= value;
  }

  return product;
}

/**
 * Collect the numeric operands of qti-min / qti-max, flattening multiple and
 * ordered containers. Returns null when any sub-expression is NULL (including
 * an empty container) or not numeric, since the operator's result is then NULL.
 */
function collectNumericOperands(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): number[] | null {
  const numbers: number[] = [];

  for (const child of getChildElements(element)) {
    const value = subEvaluate(child, itemDoc, variables);
    if (isNullValue(value)) {
      return null;
    }
    for (const v of Array.isArray(value) ? value : [value]) {
      if (typeof v !== 'number') {
        return null;
      }
      numbers.push(v);
    }
  }

  return numbers.length > 0 ? numbers : null;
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
 * Evaluate qti-integer-modulus element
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

  return a % b;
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
