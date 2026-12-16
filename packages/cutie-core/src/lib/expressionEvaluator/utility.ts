/**
 * Utility operators (type conversion, boolean checks, etc.)
 */

import { getChildElements } from '../../utils/dom.js';
import { isNullValue } from '../../utils/nullValue.js';
import { optionalAttribute, requiredAttribute, resolveFloatOrIdentifier, resolveIntOrIdentifier } from './base.js';
import { floatResult } from './operands.js';
import type { SubEvaluate } from './types.js';

/**
 * Evaluate qti-integer-to-float element: NULL if the sub-expression is NULL
 */
export function evaluateIntegerToFloat(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): number | null {
  for (const child of getChildElements(element)) {
    const value = subEvaluate(child, itemDoc, variables);
    if (isNullValue(value)) {
      return null;
    }
    if (typeof value !== 'number') {
      throw new Error(`Expected number value in <qti-integer-to-float>, got ${typeof value}`);
    }
    return parseFloat(String(value));
  }
  return 0.0;
}

/**
 * Evaluate qti-is-null element: true for NULL, including an empty string or
 * an empty container
 */
export function evaluateIsNull(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): boolean {
  for (const child of getChildElements(element)) {
    return isNullValue(subEvaluate(child, itemDoc, variables));
  }
  return true;
}

/**
 * Evaluate qti-random element
 * Selects a random value from a container (multiple or ordered), or NULL if
 * the container is NULL
 */
export function evaluateRandom(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): unknown {
  for (const child of getChildElements(element)) {
    const container = subEvaluate(child, itemDoc, variables);
    if (isNullValue(container)) {
      return null;
    }
    if (!Array.isArray(container)) {
      throw new Error(`Expected array value in <qti-random>, got ${typeof container}`);
    }
    const randomIndex = Math.floor(Math.random() * container.length);
    return container[randomIndex];
  }
  return null;
}

/**
 * Evaluate qti-random-integer: a random integer min + step * n in [min, max]
 * (QTI 3 Information Model §7.34). min, max and step are integers or variable
 * identifiers; min defaults to 0, step to 1, and max is required, so a missing
 * max throws. NULL when any of them doesn't resolve to an integer. A negative
 * step allows the same values as its absolute value, and a step of 0 allows
 * only min. The spec gives no result for an empty range (min greater than max),
 * so this gives NULL, as its operators do when there's no result (division by
 * 0, for example).
 */
export function evaluateRandomInteger(element: Element, variables: Record<string, unknown>): number | null {
  const min = optionalAttribute(element, 'min', 0, resolveIntOrIdentifier, variables);
  const max = requiredAttribute(element, 'max', resolveIntOrIdentifier, variables);
  const step = optionalAttribute(element, 'step', 1, resolveIntOrIdentifier, variables);
  if (min === null || max === null || step === null) return null;
  if (min > max) return null;

  const stride = Math.abs(step);
  const count = stride === 0 ? 1 : Math.floor((max - min) / stride) + 1;
  return min + Math.floor(Math.random() * count) * stride;
}

/**
 * Evaluate qti-random-float: a random float in [min, max] (QTI 3 Information
 * Model §7.33). min and max are doubles or variable identifiers; min defaults
 * to 0 and max is required, so a missing max throws. NULL when either doesn't
 * resolve to a number. The spec gives no result for an empty range (min greater
 * than max), so this gives NULL, as its operators do when there's no result
 * (division by 0, for example). Nor does it cover a non-finite result (an INF
 * or NaN bound); giving NULL for it, as for other float-valued operators
 * (floatResult), is Cutie's choice.
 */
export function evaluateRandomFloat(element: Element, variables: Record<string, unknown>): number | null {
  const min = optionalAttribute(element, 'min', 0, resolveFloatOrIdentifier, variables);
  const max = requiredAttribute(element, 'max', resolveFloatOrIdentifier, variables);
  if (min === null || max === null) return null;
  if (min > max) return null;

  return floatResult(min + Math.random() * (max - min));
}
