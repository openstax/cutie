import { interactionHooks } from './interactions/index.js';

/**
 * The options an interaction offers a learner guessing through tries (see
 * each interaction's guessableOptions), or null when they can't be counted:
 * an interaction without the hook, or one whose response can't be judged on
 * a retry.
 */
export function countGuessableOptions(interaction: Element, itemDoc: Document): number | null {
  return interactionHooks(interaction)?.guessableOptions?.(interaction, itemDoc) ?? null;
}
