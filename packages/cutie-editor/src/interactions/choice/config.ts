import { Element } from 'slate';
import type {
  ElementConfig,
  FeedbackIdentifier,
  QtiChoiceInteraction,
  QtiSimpleChoice,
} from '../../types.js';
import { hasMapping } from '../../utils/mappingDeclaration.js';
import { ensurePromptFirst } from '../../utils/normalization.js';
import { hasCorrectResponse } from '../../utils/responseDeclaration.js';

export const choiceInteractionConfig: ElementConfig = {
  type: 'qti-choice-interaction',
  xmlTagName: 'qti-choice-interaction',
  isVoid: false,
  isInline: false,
  needsSpacers: true,
  categories: ['interaction'],
  forbidDescendants: ['interaction'],
  matches: (element: Element) => 'type' in element && element.type === 'qti-choice-interaction',

  normalize: (editor, node, path) => ensurePromptFirst(editor, node, path),

  getFeedbackIdentifiers: (element: Element) => {
    const el = element as QtiChoiceInteraction;
    const responseId = el.attributes['response-identifier'] || 'RESPONSE';
    const identifiers: FeedbackIdentifier[] = [];

    // Only add correct/incorrect if the interaction has a correct response configured
    if (el.responseDeclaration && hasCorrectResponse(el.responseDeclaration)) {
      identifiers.push({
        id: `${responseId}_correct`,
        label: `${responseId} is correct`,
        description: 'Shown when all selected choices are correct',
      });

      identifiers.push({
        id: `${responseId}_incorrect`,
        label: `${responseId} is incorrect`,
        description: 'Shown when at least one choice is wrong',
      });

      // Add partial credit feedback when mapping is present
      if (hasMapping(el.responseDeclaration)) {
        identifiers.push({
          id: `${responseId}_partial`,
          label: `${responseId} is partially correct`,
          description: 'Shown when response has some but not full credit',
        });
      }
    }

    // Add per-choice identifiers
    for (const child of el.children) {
      if ('type' in child && child.type === 'qti-simple-choice') {
        const choice = child as QtiSimpleChoice;
        const choiceId = choice.attributes.identifier;
        if (choiceId) {
          identifiers.push({
            id: `${responseId}_choice_${choiceId}`,
            label: `${responseId} is "${choiceId}"`,
            description: `Shown when choice "${choiceId}" is selected`,
          });
        }
      }
    }

    return {
      responseIdentifier: responseId,
      interactionType: 'Choice Interaction',
      identifiers,
    };
  },
};
