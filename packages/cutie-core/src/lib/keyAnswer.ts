import { toStringList } from '../utils/typeParser.js';
import { KEY_ANSWER_ATTRIBUTE } from './content.js';
import { interactionsIn } from './interactions/index.js';
import { keyCredits } from './keyMatch.js';
import { getCorrectResponse, getResponseDeclaration } from './responseDeclarations.js';

/**
 * Picks the answer the client shows where the learner's credited values
 * (see markKeyMatches) leave something out (data-cutie-key-answer: the
 * identifiers to show, space-separated, empty when nothing is missing).
 * Where the answer key allows more than one way to fill an interaction, the
 * correct response alone can show a value as missing that the learner
 * already gave elsewhere, or one an accepted value already stands in for;
 * the pick avoids that (see each interaction's keyAnswers).
 *
 * Core stamps every holder of the interactions with keyAnswers, so a
 * holder without a stamp (a template from an older core) is the client's to
 * show the correct response for.
 *
 * Like markKeyMatches it claims only what the declared answer key says,
 * through the same credit test (keyCredits), and never sends mapped values.
 * It also reads the interaction's own structure, such as how often a choice
 * may be used.
 *
 * Call only on the template of a finished attempt that shows the correct
 * response (see applyEvaluation).
 */
export function markKeyAnswers(root: Element, itemDoc: Document, variables: Record<string, unknown>): void {
  for (const { interaction, hooks, responseIdentifier: identifier } of interactionsIn(root)) {
    if (!hooks.keyAnswers || !getResponseDeclaration(itemDoc, identifier)) continue;

    const credits = keyCredits(itemDoc, identifier, interaction);
    const correct = toStringList(getCorrectResponse(itemDoc, identifier));
    if (!credits || correct.length === 0) continue;

    for (const [holder, values] of hooks.keyAnswers(interaction, correct, toStringList(variables[identifier]), credits)) {
      holder.setAttribute(KEY_ANSWER_ATTRIBUTE, values.join(' '));
    }
  }
}
