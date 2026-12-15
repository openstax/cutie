/**
 * Arithmetic operators
 */

import { getChildElements } from '../../utils/dom.js';
import { isNullValue } from '../../utils/nullValue.js';
import { evaluateOperands, requireNumbers } from './operands.js';
import { parseRoundingMode, requireFiguresAttribute, resolveFigures, roundToFigures } from './rounding.js';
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
 * The numeric operands of qti-gcd / qti-lcm / qti-min / qti-max. Null when any
 * sub-expression is NULL or not numeric, or there are none, since the
 * operator's result is then NULL (QTI 3 Information Model §2.11.3.11,
 * §2.11.3.12, §2.11.3.13, §2.11.3.14).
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
 * The integer operands of qti-gcd / qti-lcm: as collectNumericOperands, and
 * also null when any value isn't an integer.
 */
function collectIntegerOperands(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): number[] | null {
  const numbers = collectNumericOperands(element, itemDoc, variables, subEvaluate);
  return numbers !== null && numbers.every(Number.isInteger) ? numbers : null;
}

/** The greatest common divisor of two integers' absolute values; gcd(0, 0) is 0. */
function gcdOfTwo(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    [x, y] = [y, x % y];
  }
  return x;
}

/**
 * Evaluate qti-gcd element (QTI 3 Information Model §2.11.3.11). 0 when every
 * value is 0; otherwise zeros are ignored. NULL when any value is NULL or not
 * numeric. The spec doesn't cover a numeric value that isn't an integer; NULL
 * there is Cutie's choice.
 */
export function evaluateGcd(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): number | null {
  const numbers = collectIntegerOperands(element, itemDoc, variables, subEvaluate);
  return numbers === null ? null : numbers.reduce(gcdOfTwo, 0);
}

/**
 * Evaluate qti-lcm element (QTI 3 Information Model §2.11.3.12). 0 when any
 * value is 0. NULL when any value is NULL or not numeric. The spec doesn't cover
 * a numeric value that isn't an integer, or a result too large to hold exactly;
 * NULL there is Cutie's choice.
 */
export function evaluateLcm(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): number | null {
  const numbers = collectIntegerOperands(element, itemDoc, variables, subEvaluate);
  if (numbers === null) return null;
  if (numbers.includes(0)) return 0;

  let lcm = 1;
  for (const value of numbers) {
    lcm = Math.abs(lcm / gcdOfTwo(lcm, value) * value);
    // Stop here: the lcm can only grow, and gcdOfTwo never ends on an infinite one
    if (!Number.isSafeInteger(lcm)) return null;
  }
  return lcm;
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
 * A float operator's result, or NULL when it is outside the value set defined
 * by float, not including positive and negative infinity (QTI 3 Information
 * Model §2.11.3.19 Divide, §2.11.3.30 Power): an infinite result is NULL.
 * The Information Model defines float as 32-bit, but the XSD binding uses
 * xs:double, never xs:float, for its numeric attributes, and Cutie holds floats
 * as doubles, so the range checked is the double range. A NaN result, such as
 * (-8)^(1/3), is also NULL, as an operand outside a function's natural domain
 * is for qti-math-operator (§2.11.3.39).
 */
function floatResult(value: number): number | null {
  return Number.isFinite(value) ? value : null;
}

/**
 * Evaluate qti-divide element. NULL if the divisor is zero or the result is
 * outside float (QTI 3 Information Model §2.11.3.19).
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

  return b === 0 ? null : floatResult(a / b);
}

/**
 * Evaluate qti-integer-divide element. NULL if the divisor is zero (QTI 3
 * Information Model §2.11.3.24).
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

  if (b === 0) return null;
  return Math.floor(a / b);
}

/**
 * Evaluate qti-integer-modulus element: x - z*y, where z is x and y's
 * qti-integer-divide (rounded down), so the result takes the divisor's sign
 * (QTI 3 Information Model §2.11.3.25). NULL when y is 0.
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

  if (b === 0) return null;
  return a - Math.floor(a / b) * b;
}

/**
 * The number a rounding operator rounds, or null when the operator's result is
 * NULL: a NULL or NaN sub-expression (QTI 3 Information Model §2.11.3.37,
 * §2.11.3.38, §2.11.3.43). INF and -INF pass through: rounding leaves them unchanged.
 */
function roundingOperand(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): number | null {
  const operands = evaluateOperands(element, itemDoc, variables, subEvaluate, 1);
  if (operands.some(isNullValue)) return null;
  const [value] = requireNumbers(element, operands);
  return Number.isNaN(value) ? null : value;
}

/**
 * Evaluate qti-truncate element (QTI 3 Information Model §2.11.3.38)
 */
export function evaluateTruncate(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): number | null {
  const value = roundingOperand(element, itemDoc, variables, subEvaluate);
  return value === null ? null : Math.trunc(value);
}

/**
 * Evaluate qti-round element (QTI 3 Information Model §2.11.3.37)
 */
export function evaluateRound(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): number | null {
  const value = roundingOperand(element, itemDoc, variables, subEvaluate);
  return value === null ? null : Math.round(value);
}

/**
 * Evaluate qti-round-to element: round to significant figures or decimal
 * places (QTI 3 Information Model §2.11.3.43). Both attributes are checked
 * before the operand, so a NULL operand can't hide a malformed element. The
 * spec doesn't cover a figures value that can't be resolved to an integer in
 * range for the mode; NULL there is Cutie's choice.
 */
export function evaluateRoundTo(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): number | null {
  const mode = parseRoundingMode(element);
  const rawFigures = requireFiguresAttribute(element);
  const value = roundingOperand(element, itemDoc, variables, subEvaluate);
  if (value === null) return null;
  const figures = resolveFigures(rawFigures, mode, variables);
  return figures === null ? null : roundToFigures(value, mode, figures);
}

/**
 * Evaluate qti-power element. NULL if the result is outside float (QTI 3
 * Information Model §2.11.3.30).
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
  return floatResult(Math.pow(base, exponent));
}
