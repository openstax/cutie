/**
 * Record operators
 */

import { getChildElements } from '../../utils/dom.js';
import type { RecordField } from '../../utils/typedValue.js';
import type { SubEvaluate } from './types.js';

/**
 * Evaluate qti-field-value element
 */
export function evaluateFieldValue(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): unknown {
  const fieldIdentifier = element.getAttribute('field-identifier');
  if (!fieldIdentifier) return null;

  for (const child of getChildElements(element)) {
    const record = subEvaluate(child, itemDoc, variables) as Record<string, RecordField | null>;
    if (record && typeof record === 'object' && !Array.isArray(record)) {
      return record[fieldIdentifier]?.value ?? null;
    }
    return null;
  }

  return null;
}
