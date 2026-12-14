import { Element } from 'slate';
import type { ElementConfig, FeedbackIdentifier, QtiExtendedTextInteraction } from '../../types.js';
import { responseOutcomeFeedbackIdentifiers } from '../../utils/feedbackIdentifiers.js';
import { ensurePromptFirst } from '../../utils/normalization.js';

export const extendedTextInteractionConfig: ElementConfig = {
  type: 'qti-extended-text-interaction',
  xmlTagName: 'qti-extended-text-interaction',
  isVoid: false,
  isInline: false,
  needsSpacers: true,
  categories: ['interaction'],
  forbidDescendants: ['interaction'],
  matches: (element: Element) => 'type' in element && element.type === 'qti-extended-text-interaction',

  normalize: (editor, node, path) => ensurePromptFirst(editor, node, path),

  getFeedbackIdentifiers: (element: Element) => {
    const el = element as QtiExtendedTextInteraction;
    const responseId = el.attributes['response-identifier'] || 'RESPONSE';
    const identifiers: FeedbackIdentifier[] = responseOutcomeFeedbackIdentifiers(responseId, el.responseDeclaration, {
      correct: 'Shown when response matches correct value',
      incorrect: 'Shown when response doesn\'t match correct value',
    });

    return {
      responseIdentifier: responseId,
      interactionType: 'Extended Text Interaction',
      identifiers,
    };
  },
};
