/* spell-checker: ignore multiset */
/**
 * Container operators
 */

import { getChildElements } from '../../utils/dom.js';
import { deepEqual, multisetContains } from '../../utils/equality.js';
import { isNullValue } from '../../utils/nullValue.js';
import { resolveIntOrIdentifier } from './base.js';
import { expressionCardinality } from './cardinality.js';
import { evaluateOperands, operandElements } from './operands.js';
import type { SubEvaluate } from './types.js';

/**
 * The values of an operator's sub-expressions, in order, as one sequence:
 * container sub-expressions are flattened, and NULL sub-expressions are left
 * out. NULL members of container sub-expressions are left out too, since a
 * container holds none.
 */
function containerMembers(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): unknown[] {
  return evaluateOperands(element, itemDoc, variables, subEvaluate)
    .flatMap((value) => (Array.isArray(value) ? value : [value]))
    .filter((value) => !isNullValue(value));
}

/**
 * Evaluate qti-multiple element (unordered container): NULL sub-expressions
 * are left out, and the result is NULL if nothing is left
 */
export function evaluateMultiple(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): unknown[] | null {
  const values = containerMembers(element, itemDoc, variables, subEvaluate);
  return values.length > 0 ? values : null;
}

/**
 * Evaluate qti-ordered element (ordered container): NULL sub-expressions are
 * left out, as for qti-multiple
 */
export function evaluateOrdered(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): unknown[] | null {
  return evaluateMultiple(element, itemDoc, variables, subEvaluate);
}

/**
 * Evaluate qti-container-size element: 0 if the sub-expression is NULL
 */
export function evaluateContainerSize(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): number {
  for (const child of getChildElements(element)) {
    const container = subEvaluate(child, itemDoc, variables);
    if (isNullValue(container)) {
      return 0;
    }
    if (!Array.isArray(container)) {
      throw new Error(`Expected array value in <qti-container-size>, got ${typeof container}`);
    }
    return container.length;
  }
  return 0;
}

/**
 * Evaluate qti-repeat element: an ordered container of its sub-expressions'
 * values, in order, number-repeats times. NULL sub-expressions are left out,
 * and the result is NULL if nothing is left.
 */
export function evaluateRepeat(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): unknown[] | null {
  const numberRepeats = resolveIntOrIdentifier(element.getAttribute('number-repeats') || '1', variables);

  // Per QTI spec: fewer than 1 repeat gives NULL
  if (numberRepeats === null || numberRepeats < 1) {
    return null;
  }

  // The sub-expressions are evaluated again on each repeat (QTI 3 Information Model §2.11.3.42)
  const values = Array.from({ length: numberRepeats }, () => containerMembers(element, itemDoc, variables, subEvaluate)).flat();
  return values.length > 0 ? values : null;
}

/**
 * Evaluate qti-delete element: NULL if either sub-expression is NULL
 *
 * Per QTI spec: The first sub-expression must have single cardinality (value to delete)
 * and the second must be a multiple or ordered container. The result is a new container
 * derived from the second sub-expression with all instances of the first sub-expression removed.
 */
export function evaluateDelete(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): unknown[] | null {
  const operands = evaluateOperands(element, itemDoc, variables, subEvaluate, 2);
  if (operands.some(isNullValue)) return null;
  const [valueToDelete, container] = operands;

  if (!Array.isArray(container)) {
    throw new Error(`Expected array value in <qti-delete>, got ${typeof container}`);
  }

  return container.filter(item => !deepEqual(item, valueToDelete));
}

/**
 * Evaluate qti-member element: NULL if either sub-expression is NULL
 */
export function evaluateMember(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): boolean | null {
  const operands = evaluateOperands(element, itemDoc, variables, subEvaluate, 2);
  if (operands.some(isNullValue)) return null;
  const [value, container] = operands;

  if (!Array.isArray(container)) {
    throw new Error(`Expected array value in <qti-member>, got ${typeof container}`);
  }

  return container.some(item => deepEqual(item, value));
}

/**
 * Whether the values appear in the container one after another, in order.
 *
 * QTI 3 Information Model §2.11.3.17 calls this a "strict sub-sequence within
 * the first". Following its examples, that is read as a contiguous run, which
 * may be the whole container.
 */
function containsRun(container: unknown[], run: unknown[]): boolean {
  for (let start = 0; start + run.length <= container.length; start++) {
    if (run.every((value, i) => deepEqual(container[start + i], value))) return true;
  }
  return false;
}

/**
 * Evaluate qti-contains element: NULL if either sub-expression is NULL
 *
 * Per QTI 3 Information Model §2.11.3.17: both sub-expressions are containers
 * of the same cardinality. A multiple container contains the second if it has
 * all its members, counting repeats; an ordered one if it has them as a
 * contiguous run. Containers whose cardinality can't be told are compared as
 * multiple.
 */
export function evaluateContains(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): boolean | null {
  const operands = operandElements(element, 2);
  const [container, values] = operands.map((operand) => subEvaluate(operand, itemDoc, variables));
  if (isNullValue(container) || isNullValue(values)) return null;

  if (!Array.isArray(container) || !Array.isArray(values)) {
    throw new Error(`Expected container values in <qti-contains>, got ${typeof container} and ${typeof values}`);
  }

  const [first, second] = operands.map((operand) => expressionCardinality(operand, itemDoc));
  if (first && second && first !== second) {
    throw new Error(`<qti-contains> requires sub-expressions of the same cardinality, got ${first} and ${second}`);
  }

  return (first ?? second) === 'ordered' ? containsRun(container, values) : multisetContains(container, values);
}

/**
 * Evaluate qti-index element
 *
 * Per QTI spec: 'n' is an integer or a variable identifier, and the result is
 * NULL when 'n' is out of range or the sub-expression is NULL.
 */
export function evaluateIndex(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): unknown {
  const n = resolveIntOrIdentifier(element.getAttribute('n') || '1', variables);
  const [container] = evaluateOperands(element, itemDoc, variables, subEvaluate, 1);

  if (n === null || isNullValue(container)) {
    return null;
  }

  if (!Array.isArray(container)) {
    throw new Error(`Expected array value in <qti-index>, got ${typeof container}`);
  }

  // QTI indices are 1-based
  const index = n - 1;
  if (index < 0 || index >= container.length) {
    return null;
  }

  return container[index];
}
