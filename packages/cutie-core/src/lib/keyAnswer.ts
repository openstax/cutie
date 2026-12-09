/* spell-checker: ignore hottext */
import { splitDirectedPair, toStringList } from '../utils/typeParser.js';
import { KEY_ANSWER_ATTRIBUTE } from './content.js';
import { gapChoices, gaps, matchSets, usesOf } from './interactionParts.js';
import { keyCredits } from './keyMatch.js';
import { getCorrectResponse, getResponseDeclaration } from './responseDeclarations.js';

/**
 * Picks the answer the client shows where the learner's credited values
 * (see markKeyMatches) leave something out (data-cutie-key-answer: the
 * identifiers to show, space-separated, empty when nothing is missing).
 * Where the answer key allows more than one way to fill an interaction, the
 * correct response alone can show a value as missing that the learner
 * already gave elsewhere, or one an accepted value already stands in for;
 * the pick avoids that (see each answerer).
 *
 * Core stamps every holder of the interactions in KEY_ANSWERERS, so a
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
  for (const interaction of Array.from(root.getElementsByTagName('*'))) {
    const answerer = KEY_ANSWERERS[interaction.tagName];
    const identifier = interaction.getAttribute('response-identifier');
    if (!answerer || !identifier || !getResponseDeclaration(itemDoc, identifier)) continue;

    const credits = keyCredits(itemDoc, identifier, interaction.tagName);
    const correct = toStringList(getCorrectResponse(itemDoc, identifier));
    if (!credits || correct.length === 0) continue;

    for (const [holder, values] of answerer(interaction, correct, toStringList(variables[identifier]), credits)) {
      holder.setAttribute(KEY_ANSWER_ATTRIBUTE, values.join(' '));
    }
  }
}

/**
 * The values to show at each of an interaction's holders: every holder,
 * with none where nothing is missing
 */
type KeyAnswerer = (
  interaction: Element,
  correct: string[],
  response: string[],
  credits: (value: unknown) => boolean
) => Map<Element, string[]>;

const KEY_ANSWERERS: Record<string, KeyAnswerer> = {
  'qti-choice-interaction': answerOptions,
  'qti-hottext-interaction': answerOptions,
  // A gap holds one choice
  'qti-gap-match-interaction': (interaction, ...rest) =>
    answerTargets(gapChoices(interaction), gaps(interaction).map((gap) => ({ element: gap, holds: 1 })), ...rest),
  'qti-match-interaction': (interaction, ...rest) => {
    const sets = matchSets(interaction);
    if (!sets) return new Map();
    return answerTargets(sets.sources, sets.targets.map((target) => ({ element: target, holds: usesOf(target) })), ...rest);
  },
};

/**
 * Choice and hottext: the interaction holds the set of chosen options. Each
 * correct value stands for one option the answer needs; each credited
 * option chosen (correct or accepted) fills one, and the rest are shown as
 * the correct options not chosen, in the correct response's order. An
 * option is used once, so a correct one not chosen is always free.
 */
function answerOptions(
  interaction: Element,
  correct: string[],
  response: string[],
  credits: (value: unknown) => boolean
): Map<Element, string[]> {
  const needed = unique(correct);
  const missing = needed.length - response.filter(credits).length;
  const shown = needed.filter((value) => !response.includes(value)).slice(0, Math.max(0, missing));
  return new Map([[interaction, shown]]);
}

interface Target {
  element: Element;
  /** How many choices it holds at most */
  holds: number;
}

/**
 * Gap match and match: directedPairs "choice target", each target holding up
 * to `holds` choices. A target needs as many choices as its correct pairs,
 * up to what it holds (correct pairs beyond that are alternatives), less the
 * credited choices placed there. Its needs are filled from the choices
 * still free under their match-max:
 *
 * 1. Each credited placement uses one of its choice's uses. A placement
 *    that isn't credited uses nothing.
 * 2. Each target, in document order, takes the choices the correct response
 *    gives it, in that order, while they are free,
 * 3. then the free choices, in the order the template lists them (shuffled,
 *    when the interaction shuffles), that the key would credit there,
 * 4. and any need still left shows the next choices its correct response
 *    gives it, though they are used elsewhere.
 * A target never shows a choice it holds or one it already shows.
 *
 * Every choice picked in 2 and 3 uses a use. The passes are greedy, first
 * come first served, so they can leave a target to fall back on a used
 * choice where another assignment would have found it a free one (a target
 * whose correct pairs are alternatives takes the first, which a later
 * target may need, or keys that accept different alternatives at different
 * targets).
 *
 * Step 3 trusts the mapping to credit only pairings the interaction's
 * match-group allows; an item whose mapping credits a forbidden pairing is
 * the author's to keep consistent.
 */
function answerTargets(
  choices: Element[],
  targets: Target[],
  correct: string[],
  response: string[],
  credits: (value: unknown) => boolean
): Map<Element, string[]> {
  const correctPairs = correct.map(splitDirectedPair);
  const correctAt = (target: string) => unique(correctPairs.filter((pair) => pair.target === target).map((pair) => pair.source));

  const uses = new Map(choices.map((choice) => [choice.getAttribute('identifier') ?? '', usesOf(choice)]));
  const isFree = (choice: string) => (uses.get(choice) ?? 0) > 0;
  const use = (choice: string) => uses.set(choice, (uses.get(choice) ?? 0) - 1);

  // 1. The learner's credited placements claim their choices
  const held = new Map<string, string[]>();
  for (const value of response.filter(credits)) {
    const { source, target } = splitDirectedPair(value);
    held.set(target, [...(held.get(target) ?? []), source]);
    use(source);
  }

  const open = targets.map(({ element, holds }) => {
    const id = element.getAttribute('identifier') ?? '';
    const holding = held.get(id) ?? [];
    return { element, id, holding, shown: [] as string[], needs: Math.min(correctAt(id).length, holds) - holding.length };
  });
  const canShow = (target: (typeof open)[number], choice: string) =>
    target.shown.length < target.needs && !target.holding.includes(choice) && !target.shown.includes(choice);
  const show = (target: (typeof open)[number], choices: string[], claim: boolean) => {
    for (const choice of choices) {
      if (!canShow(target, choice) || (claim && !isFree(choice))) continue;
      target.shown.push(choice);
      if (claim) use(choice);
    }
  };

  // 2. Each target's own correct choices, while they are free
  for (const target of open) show(target, correctAt(target.id), true);

  // 3. Else free choices the key credits there
  for (const target of open) {
    show(target, Array.from(uses.keys()).filter((choice) => credits(`${choice} ${target.id}`)), true);
  }

  // 4. Else its own correct choices, though other targets use them
  for (const target of open) show(target, correctAt(target.id), false);

  return new Map(open.map((target) => [target.element, target.shown]));
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}
