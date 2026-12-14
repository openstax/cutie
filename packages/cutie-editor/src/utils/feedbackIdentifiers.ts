import type { Descendant, Element } from 'slate';
import { getElementFeedbackIdentifiers } from '../plugins/withQtiInteractions.js';
import type { XmlNode } from '../serialization/xmlNode.js';
import type { FeedbackIdentifier, FeedbackIdentifierSource, SlateElement } from '../types.js';
import { hasMapping } from './mappingDeclaration.js';
import { hasCorrectResponse } from './responseDeclaration.js';

// Re-export types for convenience
export type { FeedbackIdentifier, FeedbackIdentifierSource };

/**
 * Item-level feedback identifier, set whenever response processing runs.
 * Editor items are never adaptive, so response processing only runs when a
 * submission completes the item: this feedback shows on completion whatever
 * the learner's verdict (a try that falls short resets outcomes, hiding it).
 */
export const ITEM_COMPLETED_FEEDBACK_ID = 'ITEM_completed';

const ITEM_COMPLETED_OPTION = {
  id: ITEM_COMPLETED_FEEDBACK_ID,
  label: 'Item is completed',
  description: 'Shown once the item is completed, whether the response is correct or incorrect',
  interactionType: 'item',
  responseIdentifier: '',
};

/**
 * Check if a feedback identifier is the item-level completed identifier
 */
export function isItemFeedbackIdentifier(identifier: string): boolean {
  return identifier === ITEM_COMPLETED_FEEDBACK_ID;
}

/**
 * The feedback identifiers for a response's verdict, which response processing
 * sets from its correctness check (see createResponseFeedbackCondition):
 * {responseId}_correct and _incorrect when the response has a correct
 * response, and _partial too when it is mapped (partial credit).
 *
 * @param wording - How the interaction describes a correct and an incorrect response
 */
export function responseOutcomeFeedbackIdentifiers(
  responseId: string,
  responseDeclaration: XmlNode | undefined,
  wording: { correct: string; incorrect: string }
): FeedbackIdentifier[] {
  if (!responseDeclaration || !hasCorrectResponse(responseDeclaration)) return [];

  const identifiers: FeedbackIdentifier[] = [
    { id: `${responseId}_correct`, label: `${responseId} is correct`, description: wording.correct },
    { id: `${responseId}_incorrect`, label: `${responseId} is incorrect`, description: wording.incorrect },
  ];
  if (hasMapping(responseDeclaration)) {
    identifiers.push({
      id: `${responseId}_partial`,
      label: `${responseId} is partially correct`,
      description: 'Shown when response has some but not full credit',
    });
  }
  return identifiers;
}

/**
 * Get available feedback identifiers for a single interaction element.
 * Uses the registry-based approach via element configs.
 */
export function getFeedbackIdentifiersForInteraction(
  element: SlateElement
): FeedbackIdentifierSource | null {
  return getElementFeedbackIdentifiers(element as Element);
}

/**
 * Recursively collect all feedback identifiers from all interactions in a document
 */
export function collectFeedbackIdentifiers(nodes: Descendant[]): FeedbackIdentifierSource[] {
  const sources: FeedbackIdentifierSource[] = [];

  function traverse(node: Descendant): void {
    if ('type' in node) {
      const element = node as SlateElement;
      const source = getFeedbackIdentifiersForInteraction(element);
      if (source) {
        sources.push(source);
      }

      // Traverse children
      if ('children' in element && Array.isArray(element.children)) {
        for (const child of element.children) {
          traverse(child as Descendant);
        }
      }
    }
  }

  for (const node of nodes) {
    traverse(node);
  }

  return sources;
}

/**
 * Get all feedback identifier IDs as a flat set
 */
export function getAllFeedbackIdentifierIds(nodes: Descendant[]): Set<string> {
  return new Set(getAllFeedbackIdentifierOptions(nodes).map(option => option.id));
}

/**
 * Find all feedback identifier options as a flat list for dropdowns
 */
export function getAllFeedbackIdentifierOptions(
  nodes: Descendant[]
): Array<{ id: string; label: string; description: string; interactionType: string; responseIdentifier: string }> {
  const sources = collectFeedbackIdentifiers(nodes);
  const options: Array<{
    id: string;
    label: string;
    description: string;
    interactionType: string;
    responseIdentifier: string;
  }> = [];

  for (const source of sources) {
    for (const identifier of source.identifiers) {
      options.push({
        ...identifier,
        interactionType: source.interactionType,
        responseIdentifier: source.responseIdentifier,
      });
    }
  }

  // Item-level feedback needs response processing, so only once there is an interaction
  if (sources.length > 0) {
    options.push(ITEM_COMPLETED_OPTION);
  }

  return options;
}

/**
 * Parse a response-level feedback identifier to extract its components
 * Returns null if not a recognized pattern (including the item-level identifier)
 */
export function parseFeedbackIdentifier(
  identifier: string
): { responseIdentifier: string; type: 'correct' | 'incorrect' | 'partial' | 'choice'; choiceId?: string } | null {
  if (isItemFeedbackIdentifier(identifier)) {
    return null;
  }

  // Check for _correct suffix
  if (identifier.endsWith('_correct')) {
    return {
      responseIdentifier: identifier.slice(0, -'_correct'.length),
      type: 'correct',
    };
  }

  // Check for _incorrect suffix
  if (identifier.endsWith('_incorrect')) {
    return {
      responseIdentifier: identifier.slice(0, -'_incorrect'.length),
      type: 'incorrect',
    };
  }

  // Check for _partial suffix
  if (identifier.endsWith('_partial')) {
    return {
      responseIdentifier: identifier.slice(0, -'_partial'.length),
      type: 'partial',
    };
  }

  // Check for _choice_{id} pattern
  const choiceMatch = identifier.match(/^(.+)_choice_(.+)$/);
  if (choiceMatch) {
    return {
      responseIdentifier: choiceMatch[1],
      type: 'choice',
      choiceId: choiceMatch[2],
    };
  }

  return null;
}

/**
 * Check if a feedback identifier follows the standard naming pattern
 * that we can manage (regenerate) in response processing
 */
export function isStandardFeedbackIdentifier(identifier: string): boolean {
  return isItemFeedbackIdentifier(identifier) || parseFeedbackIdentifier(identifier) !== null;
}
