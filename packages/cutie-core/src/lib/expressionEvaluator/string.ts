/**
 * String operators
 */

import { isNullValue } from '../../utils/nullValue.js';
import { matchesXmlSchemaPattern } from '../../utils/xmlSchemaPattern.js';
import { evaluateOperands } from './operands.js';
import type { SubEvaluate } from './types.js';

/**
 * Evaluate qti-substring element: true when the first expression is a
 * substring of the second (QTI 3 Information Model §2.11.3.46). NULL if either
 * sub-expression is NULL.
 */
export function evaluateSubstring(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): boolean | null {
  const operands = evaluateOperands(element, itemDoc, variables, subEvaluate, 2);
  if (operands.some(isNullValue)) return null;

  const caseSensitive = element.getAttribute('case-sensitive') !== 'false';
  const [substring, text] = operands.map((value) => (caseSensitive ? String(value) : String(value).toLowerCase()));
  return text.includes(substring);
}

/**
 * Evaluate qti-string-match element: NULL if either sub-expression is NULL
 */
export function evaluateStringMatch(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): boolean | null {
  const operands = evaluateOperands(element, itemDoc, variables, subEvaluate, 2);
  if (operands.some(isNullValue)) return null;

  const caseSensitive = element.getAttribute('case-sensitive') !== 'false';
  const [str1, str2] = operands.map((value) => (caseSensitive ? String(value) : String(value).toLowerCase()));
  return str1 === str2;
}

/**
 * Evaluate qti-pattern-match element: NULL if the sub-expression is NULL
 */
export function evaluatePatternMatch(
  element: Element,
  itemDoc: Document,
  variables: Record<string, unknown>,
  subEvaluate: SubEvaluate
): boolean | null {
  const [value] = evaluateOperands(element, itemDoc, variables, subEvaluate, 1);
  if (isNullValue(value)) return null;

  const pattern = element.getAttribute('pattern');
  if (!pattern) return false;

  return matchesXmlSchemaPattern(pattern, String(value));
}
