import type { XmlNode } from '../../types.js';
import { getCorrectValues, updateCardinality } from '../../utils/responseDeclaration.js';

/**
 * The response cardinality a choice interaction needs. QTI 3: max-choices
 * 0 or above 1 needs multiple; single holds at most one correct value.
 */
export function choiceCardinality(maxChoices: string, correctCount: number): 'single' | 'multiple' {
  return maxChoices === '1' && correctCount <= 1 ? 'single' : 'multiple';
}

/**
 * The declaration with the cardinality its correct values and max-choices
 * need. Anything that changes an existing choice interaction's declaration
 * goes through this, so cardinality stays in step with the correct values.
 */
export function withChoiceCardinality(decl: XmlNode, maxChoices: string): XmlNode {
  return updateCardinality(decl, choiceCardinality(maxChoices, getCorrectValues(decl).length));
}
