import { readValueContainer } from '../utils/valueContainer.js';
import { checkDeclaredMaximum } from './deriveMaxScore.js';
import { evaluateBaseValue } from './expressionEvaluator/base.js';
import { templateProcessingTargets } from './initializeState.js';
import { getCorrectResponse, getResponseMapping } from './responseDeclarations.js';
import { responseProcessingTargets } from './responseProcessing.js';
import { getVariableType } from './variableTypes.js';

/**
 * Reads every authored value the item's processing could read, and looks up
 * the type of every variable it could set, so a value that isn't one of its
 * base type or a variable that isn't declared throws before the attempt begins
 * rather than when a learner submits. A declared maximum score that isn't
 * valid throws too (see checkDeclaredMaximum). Takes the attempt's clone of the item (see
 * instantiateTemplate), so correct responses template processing set are
 * checked too.
 */
export function checkAuthoredValues(itemDoc: Document): void {
  for (const tagName of ['qti-response-declaration', 'qti-outcome-declaration', 'qti-template-declaration']) {
    for (const declaration of Array.from(itemDoc.getElementsByTagName(tagName))) {
      readValueContainer(declaration, 'qti-default-value');
      const identifier = declaration.getAttribute('identifier');
      if (identifier) getVariableType(itemDoc, identifier);
    }
  }

  for (const declaration of Array.from(itemDoc.getElementsByTagName('qti-response-declaration'))) {
    const identifier = declaration.getAttribute('identifier') ?? '';
    getCorrectResponse(itemDoc, identifier);
    getResponseMapping(itemDoc, identifier);
  }

  Array.from(itemDoc.getElementsByTagName('qti-base-value')).forEach(evaluateBaseValue);

  for (const identifier of [...templateProcessingTargets(itemDoc), ...responseProcessingTargets(itemDoc)]) {
    if (identifier) getVariableType(itemDoc, identifier);
  }

  checkDeclaredMaximum(itemDoc);
}
