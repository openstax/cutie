/**
 * Logical operators
 *
 * QTI logic is three-valued: a sub-expression may be NULL as well as true or
 * false (QTI 3 Information Model §2.11.3.1, §2.11.3.10, §2.11.3.15,
 * §2.11.3.35).
 */

import { getChildElements } from '../../utils/dom.js';
import { isNullValue } from '../../utils/nullValue.js';
import { resolveIntOrIdentifier } from './base.js';
import { evaluateOperands } from './operands.js';
import type { SubEvaluate } from './types.js';

/**
 * Checks that a sub-expression of a logical operator is a boolean, or NULL
 */
function requireBooleanOrNull(element: Element, value: unknown): boolean | null {
  if (isNullValue(value)) return null;
  if (typeof value !== 'boolean') {
    throw new Error(`Expected boolean value in <${element.localName}>, got ${typeof value}`);
  }
  return value;
}

/**
 * Evaluates the sub-expressions of qti-and / qti-or in order. Any one equal to
 * `decisive` decides the result, and the rest aren't evaluated. Otherwise the
 * result is NULL if any was NULL, and the opposite of `decisive` if none was.
 */
function evaluateThreeValued(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate,
  decisive: boolean
): boolean | null {
  let sawNull = false;
  for (const child of getChildElements(element)) {
    const value = requireBooleanOrNull(element, subEvaluate(child, itemDoc, variables));
    if (value === decisive) return decisive;
    if (value === null) sawNull = true;
  }
  return sawNull ? null : !decisive;
}

/**
 * Evaluate qti-and element: false if any sub-expression is false; otherwise
 * NULL if any is NULL; otherwise true
 */
export function evaluateAnd(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): boolean | null {
  return evaluateThreeValued(element, itemDoc, variables, subEvaluate, false);
}

/**
 * Evaluate qti-or element: true if any sub-expression is true; otherwise NULL
 * if any is NULL; otherwise false
 */
export function evaluateOr(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): boolean | null {
  return evaluateThreeValued(element, itemDoc, variables, subEvaluate, true);
}

/**
 * Evaluate qti-any-n element: true when between min and max of the single
 * boolean sub-expressions are true, whatever the NULL ones are; false when more
 * than max are true, or when fewer than min would be even if every NULL one
 * were true; otherwise NULL. min and max are integers or variable identifiers;
 * one that doesn't resolve to an integer gives NULL.
 * A missing min counts as 1 and a missing max as unbounded.
 */
export function evaluateAnyN(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): boolean | null {
  const min = element.hasAttribute('min')
    ? resolveIntOrIdentifier(element.getAttribute('min')!, variables) : 1;
  const max = element.hasAttribute('max')
    ? resolveIntOrIdentifier(element.getAttribute('max')!, variables) : Infinity;
  const values = evaluateOperands(element, itemDoc, variables, subEvaluate)
    .map((value) => requireBooleanOrNull(element, value));
  if (min === null || max === null) return null;
  const trueCount = values.filter((v) => v === true).length;
  const nullCount = values.filter((v) => v === null).length;
  if (trueCount + nullCount < min || trueCount > max) return false;
  if (trueCount >= min && trueCount + nullCount <= max) return true;
  return null;
}

/**
 * Evaluate qti-not element: NULL if the sub-expression is NULL
 */
export function evaluateNot(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): boolean | null {
  const [operand] = evaluateOperands(element, itemDoc, variables, subEvaluate, 1);
  const value = requireBooleanOrNull(element, operand);
  return value === null ? null : !value;
}

/**
 * Whether the condition of a rule (such as qti-response-if, qti-template-if or
 * qti-template-constraint) holds. Only true holds: a NULL condition counts as
 * false (QTI 3 Information Model, ResponseIf and TemplateIf: the sub-rules are
 * skipped "including if the expression is NULL"; TemplateConstraint likewise).
 *
 * @param value - The evaluated condition
 * @param ruleName - The rule's element name, for the error message
 * @throws When the condition is neither a boolean nor NULL
 */
export function conditionHolds(value: unknown, ruleName: string): boolean {
  if (isNullValue(value)) return false;
  if (typeof value !== 'boolean') {
    throw new Error(`Expected boolean value in <${ruleName}> condition, got ${typeof value}`);
  }
  return value;
}
