/**
 * Container operators
 */

import { getChildElements } from '../../utils/dom.js';
import { deepEqual } from '../../utils/equality.js';
import { isNullValue } from '../../utils/nullValue.js';
import { resolveIntOrIdentifier } from './base.js';
import { evaluateOperands, operandElements } from './operands.js';
import type { SubEvaluate } from './types.js';

/**
 * Evaluate qti-multiple element (unordered container)
 */
export function evaluateMultiple(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): unknown[] {
  const values: unknown[] = [];

  for (const child of getChildElements(element)) {
    const value = subEvaluate(child, itemDoc, variables);
    if (Array.isArray(value)) {
      values.push(...value);
    } else {
      values.push(value);
    }
  }

  return values;
}

/**
 * Evaluate qti-ordered element (ordered container)
 */
export function evaluateOrdered(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): unknown[] {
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
 * Evaluate qti-repeat element
 */
export function evaluateRepeat(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): unknown[] | null {
  const numberRepeats = resolveIntOrIdentifier(element.getAttribute('number-repeats') || '1', variables);

  const children = operandElements(element, 1);

  // Per QTI spec: fewer than 1 repeat gives NULL
  if (numberRepeats === null || numberRepeats < 1) {
    return null;
  }

  const result: unknown[] = [];

  const value = subEvaluate(children[0], itemDoc, variables);
  for (let j = 0; j < numberRepeats; j++) {
    result.push(value);
  }

  return result;
}

/**
 * Evaluate qti-delete element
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
): unknown[] {
  const values: unknown[] = [];

  for (const child of getChildElements(element)) {
    values.push(subEvaluate(child, itemDoc, variables));
  }

  if (values.length >= 2) {
    const valueToDelete = values[0];
    const container = values[1] as unknown[];

    if (Array.isArray(container)) {
      return container.filter(item => !deepEqual(item, valueToDelete));
    }
  }

  return [];
}

/**
 * Evaluate qti-member element
 */
export function evaluateMember(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): boolean | null {
  const [value, container] = evaluateOperands(element, itemDoc, variables, subEvaluate, 2);

  if (!Array.isArray(container)) {
    // Only a NULL that isn't a container gives NULL here; an empty container or
    // a NULL value still gives false for now (suggested_spec_corrections.md §4)
    if (isNullValue(container)) {
      return null;
    }
    throw new Error(`Expected array value in <qti-member>, got ${typeof container}`);
  }

  return container.some(item => deepEqual(item, value));
}

/**
 * Evaluate qti-contains element
 */
export function evaluateContains(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): boolean | null {
  const [container, value] = evaluateOperands(element, itemDoc, variables, subEvaluate, 2);

  if (!Array.isArray(container)) {
    // Only a NULL that isn't a container gives NULL here; an empty container or
    // a NULL value still gives false for now (suggested_spec_corrections.md §4)
    if (isNullValue(container)) {
      return null;
    }
    throw new Error(`Expected array value in <qti-contains>, got ${typeof container}`);
  }

  return container.some(item => deepEqual(item, value));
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
