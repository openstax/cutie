import type { Element } from 'slate';
import type { ElementConfig, FeedbackIdentifier, QtiTextEntryInteraction } from '../../types.js';
import { responseOutcomeFeedbackIdentifiers } from '../../utils/feedbackIdentifiers.js';

export const textEntryInteractionConfig: ElementConfig = {
  type: 'qti-text-entry-interaction',
  xmlTagName: 'qti-text-entry-interaction',
  isVoid: true,
  isInline: true,
  needsSpacers: false, // Inline elements don't need spacers
  categories: ['interaction'],
  forbidDescendants: [], // Void element, can't have descendants
  matches: (element: Element) => 'type' in element && element.type === 'qti-text-entry-interaction',

  getFeedbackIdentifiers: (element: Element) => {
    const el = element as QtiTextEntryInteraction;
    const responseId = el.attributes['response-identifier'] || 'RESPONSE';
    const identifiers: FeedbackIdentifier[] = responseOutcomeFeedbackIdentifiers(responseId, el.responseDeclaration, {
      correct: 'Shown when response matches correct value',
      incorrect: 'Shown when response doesn\'t match correct value',
    });

    return {
      responseIdentifier: responseId,
      interactionType: 'Text Entry Interaction',
      identifiers,
    };
  },
};
