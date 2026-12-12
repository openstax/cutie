import { Element } from 'slate';
import type {
  ElementConfig,
  FeedbackIdentifier,
  QtiChoiceInteraction,
  QtiSimpleChoice,
} from '../../types.js';
import { responseOutcomeFeedbackIdentifiers } from '../../utils/feedbackIdentifiers.js';
import { ensurePromptFirst } from '../../utils/normalization.js';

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
    const identifiers: FeedbackIdentifier[] = responseOutcomeFeedbackIdentifiers(responseId, el.responseDeclaration, {
      correct: 'Shown when all selected choices are correct',
      incorrect: 'Shown when at least one choice is wrong',
    });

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
