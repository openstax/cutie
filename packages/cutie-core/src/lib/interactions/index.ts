/* spell-checker: ignore hottext */
import { choiceInteraction } from './choice.js';
import { extendedTextInteraction } from './extendedText.js';
import { gapMatchInteraction } from './gapMatch.js';
import { hotspotInteraction } from './hotspot.js';
import { hottextInteraction } from './hottext.js';
import { inlineChoiceInteraction } from './inlineChoice.js';
import { matchInteraction } from './match.js';
import { orderInteraction } from './order.js';
import { selectPointInteraction } from './selectPoint.js';
import { textEntryInteraction } from './textEntry.js';
import type { InteractionHooks, TemplateHide } from './types.js';

export type { InteractionHooks, KeyHolding, TemplateHide } from './types.js';

/**
 * The hooks of every interaction core knows, by tag name. An interaction
 * missing here, or a hook missing from its module, takes no part in what the
 * hook is for (see InteractionHooks).
 */
const INTERACTIONS = new Map<string, InteractionHooks>([
  ['qti-choice-interaction', choiceInteraction],
  ['qti-extended-text-interaction', extendedTextInteraction],
  ['qti-gap-match-interaction', gapMatchInteraction],
  ['qti-hotspot-interaction', hotspotInteraction],
  ['qti-hottext-interaction', hottextInteraction],
  ['qti-inline-choice-interaction', inlineChoiceInteraction],
  ['qti-match-interaction', matchInteraction],
  ['qti-order-interaction', orderInteraction],
  ['qti-select-point-interaction', selectPointInteraction],
  ['qti-text-entry-interaction', textEntryInteraction],
]);

/**
 * Every interaction's template hide handlers, by the tag they handle (see
 * InteractionHooks.templateHide). Throws when two interactions handle one tag.
 */
export function collectTemplateHides(interactions: ReadonlyMap<string, InteractionHooks>): Map<string, TemplateHide> {
  const handlers = new Map<string, TemplateHide>();
  const owners = new Map<string, string>();

  for (const [interactionTag, hooks] of interactions) {
    for (const [tag, hide] of Object.entries(hooks.templateHide ?? {})) {
      const owner = owners.get(tag);
      if (owner) {
        throw new Error(`<${tag}> has template hide handlers from both <${owner}> and <${interactionTag}>`);
      }
      owners.set(tag, interactionTag);
      handlers.set(tag, hide);
    }
  }

  return handlers;
}

const TEMPLATE_HIDES = collectTemplateHides(INTERACTIONS);

/**
 * How template processing hides an element, or undefined when no interaction
 * handles its tag (see InteractionHooks.templateHide)
 */
export function templateHide(element: Element): TemplateHide | undefined {
  return TEMPLATE_HIDES.get(element.tagName);
}

/** An interaction's hooks, or undefined for an element core has none for */
export function interactionHooks(element: Element): InteractionHooks | undefined {
  return INTERACTIONS.get(element.tagName);
}

/** An interaction bound to a response, with its hooks */
export interface BoundInteraction {
  interaction: Element;
  hooks: InteractionHooks;
  responseIdentifier: string;
}

/**
 * The interactions in a document or under an element that have hooks and are
 * bound to a response, in document order
 */
export function interactionsIn(root: Document | Element): BoundInteraction[] {
  return Array.from(root.getElementsByTagName('*')).flatMap((interaction) => {
    const hooks = interactionHooks(interaction);
    const responseIdentifier = interaction.getAttribute('response-identifier');
    return hooks && responseIdentifier ? [{ interaction, hooks, responseIdentifier }] : [];
  });
}

/** The interaction bound to a response, or null when none with hooks is */
export function findInteraction(root: Document | Element, responseIdentifier: string): BoundInteraction | null {
  return interactionsIn(root).find((bound) => bound.responseIdentifier === responseIdentifier) ?? null;
}
