/**
 * Utility operators (type conversion, boolean checks, etc.)
 */

import { getChildElements } from '../../utils/dom.js';
import { isNullValue } from '../../utils/nullValue.js';
import { optionalAttribute, resolveFloatOrIdentifier, resolveIntOrIdentifier } from './base.js';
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
 * max throws. NULL when any of them doesn't resolve to an integer.
 */
export function evaluateRandomInteger(element: Element, variables: Record<string, unknown>): number | null {
  if (!element.hasAttribute('max')) throw new Error('<qti-random-integer> requires a max attribute');
  const min = optionalAttribute(element, 'min', 0, resolveIntOrIdentifier, variables);
  const max = resolveIntOrIdentifier(element.getAttribute('max')!, variables);
  const step = optionalAttribute(element, 'step', 1, resolveIntOrIdentifier, variables);
  if (min === null || max === null || step === null) return null;

  const range = Math.floor((max - min) / step) + 1;
  const randomStep = Math.floor(Math.random() * range);

  return min + randomStep * step;
}

/**
 * Evaluate qti-random-float: a random float in [min, max] (QTI 3 Information
 * Model §7.33). min and max are doubles or variable identifiers; min defaults
 * to 0 and max is required, so a missing max throws. NULL when either doesn't
 * resolve to a number. The spec doesn't cover a non-finite result (an INF or
 * NaN bound); giving NULL for it, as for other float-valued operators
 * (floatResult), is Cutie's choice.
 */
export function evaluateRandomFloat(element: Element, variables: Record<string, unknown>): number | null {
  if (!element.hasAttribute('max')) throw new Error('<qti-random-float> requires a max attribute');
  const min = optionalAttribute(element, 'min', 0, resolveFloatOrIdentifier, variables);
  const max = resolveFloatOrIdentifier(element.getAttribute('max')!, variables);
  if (min === null || max === null) return null;

  return floatResult(min + Math.random() * (max - min));
}
