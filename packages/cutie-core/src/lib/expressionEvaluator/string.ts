/**
 * String operators
 */

import { getChildElements } from '../../utils/dom.js';
import { matchesXmlSchemaPattern } from '../../utils/xmlSchemaPattern.js';
import type { SubEvaluate } from './types.js';

/**
 * Evaluate qti-substring element: true when the first expression is a
 * substring of the second (QTI 3 Information Model §2.11.3.46)
 */
export function evaluateSubstring(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): boolean {
  const caseSensitive = element.getAttribute('case-sensitive') !== 'false';
  const values: string[] = [];

  for (const child of getChildElements(element)) {
    values.push(String(subEvaluate(child, itemDoc, variables)));
  }

  if (values.length >= 2) {
    const substring = caseSensitive ? values[0] : values[0].toLowerCase();
    const text = caseSensitive ? values[1] : values[1].toLowerCase();
    return text.includes(substring);
  }

  return false;
}

/**
 * Evaluate qti-string-match element
 */
export function evaluateStringMatch(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): boolean {
  const caseSensitive = element.getAttribute('case-sensitive') !== 'false';
  const values: string[] = [];

  for (const child of getChildElements(element)) {
    values.push(String(subEvaluate(child, itemDoc, variables)));
  }

  if (values.length >= 2) {
    const str1 = caseSensitive ? values[0] : values[0].toLowerCase();
    const str2 = caseSensitive ? values[1] : values[1].toLowerCase();
    return str1 === str2;
  }

  return false;
}

/**
 * Evaluate qti-pattern-match element
 */
export function evaluatePatternMatch(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): boolean {
  const pattern = element.getAttribute('pattern');
  if (!pattern) return false;

  for (const child of getChildElements(element)) {
    const value = String(subEvaluate(child, itemDoc, variables));
    return matchesXmlSchemaPattern(pattern, value);
  }

  return false;
}
