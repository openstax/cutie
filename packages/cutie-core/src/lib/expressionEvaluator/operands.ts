/**
 * Operand helpers shared by the expression operators
 */

import { getChildElements } from '../../utils/dom.js';
import type { SubEvaluate } from './types.js';

/**
 * The operand elements of an operator, checking that there are exactly
 * `arity` of them when an arity is given.
 */
export function operandElements(element: Element, arity?: number): Element[] {
  const children = Array.from(getChildElements(element));
  if (arity !== undefined && children.length !== arity) {
    throw new Error(`<${element.localName}> requires exactly ${arity} operand${arity === 1 ? '' : 's'}`);
  }
  return children;
}

/**
 * Evaluates the operands of an operator in order, checking that there are
 * exactly `arity` of them when an arity is given. NULL operands are returned
 * as they are: each operator applies its own NULL rule.
 */
export function evaluateOperands(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate,
  arity?: number
): unknown[] {
  return operandElements(element, arity).map((child) => subEvaluate(child, itemDoc, variables));
}

/**
 * Checks that an operator's (non-NULL) operands are all numbers.
 */
export function requireNumbers(element: Element, operands: unknown[]): number[] {
  if (!operands.every((value): value is number => typeof value === 'number')) {
    const types = operands.map((value) => typeof value).join(' and ');
    throw new Error(`Expected number values in <${element.localName}>, got ${types}`);
  }
  return operands;
}

/**
 * A float-valued operator's result, or NULL when it is outside the value set
 * defined by float, not including positive and negative infinity (QTI 3
 * Information Model §2.11.3.19 Divide, §2.11.3.30 Power): an infinite result is
 * NULL.
 * The Information Model defines float as 32-bit, but the XSD binding uses
 * xs:double, never xs:float, for its numeric attributes, and Cutie holds floats
 * as doubles, so the range checked is the double range. A NaN result, such as
 * (-8)^(1/3), is also NULL, as an operand outside a function's natural domain
 * is for qti-math-operator (§2.11.3.39).
 */
export function floatResult(value: number): number | null {
  return Number.isFinite(value) ? value : null;
}
