import { splitDirectedPair, toStringList } from '../utils/typeParser.js';
import { KEY_ANSWER_ATTRIBUTE } from './content.js';
import { isAcceptedInGap } from './keyMatch.js';
import { getCorrectResponse, getResponseDeclaration, getResponseMapping } from './responseDeclarations.js';

/**
 * Picks the answer the client shows with each keyed control holding no
 * correct or accepted value (data-cutie-key-answer, holding one value), for
 * the interactions in KEY_ANSWERERS. Where the answer key allows more than
 * one way to fill an interaction, the correct response alone can suggest a
 * value the learner already put to use elsewhere; the pick avoids that where
 * it can (see each answerer). Without the attribute, as in a template from
 * an older core, the client shows the correct response.
 *
 * Like markKeyMatches it claims only what the declared answer key says (the
 * qti-correct-response and qti-mapping, through the same accepted test), and
 * never sends mapped values. It also reads the interaction's own structure,
 * such as how often a choice may be used.
 *
 * Call only on the template of a finished attempt that shows the correct
 * response (see applyEvaluation).
 */
export function markKeyAnswers(root: Element, itemDoc: Document, variables: Record<string, unknown>): void {
  for (const interaction of Array.from(root.getElementsByTagName('*'))) {
    const answerer = KEY_ANSWERERS[interaction.tagName];
    const identifier = interaction.getAttribute('response-identifier');
    if (!answerer || !identifier || !getResponseDeclaration(itemDoc, identifier)) continue;
    answerer(interaction, itemDoc, identifier, variables[identifier]);
  }
}

/**
 * Stamps the answer to show on each of an interaction's controls that needs one
 */
type KeyAnswerer = (interaction: Element, itemDoc: Document, identifier: string, response: unknown) => void;

const KEY_ANSWERERS: Record<string, KeyAnswerer> = {
  'qti-gap-match-interaction': answerGaps,
};

const GAP_CHOICES = new Set(['qti-gap-text', 'qti-gap-img']);

/**
 * Gives every keyed qti-gap that holds no correct or accepted choice the
 * choice to show there, the choice's identifier, from the choices still free:
 *
 * 1. Each correct or accepted placement uses up one of its choice's
 *    match-max uses. A placement that doesn't belong in its gap uses up
 *    nothing.
 * 2. Each such gap, in document order, takes the first choice the correct
 *    response gives it that is still free,
 * 3. then each left takes the first free choice, in the order the template
 *    lists them (shuffled, when the interaction shuffles), that the key
 *    would accept there (see isAcceptedInGap),
 * 4. and any still left shows the first choice its correct response gives
 *    it, though that choice is used elsewhere.
 *
 * Every choice picked in 2 and 3 uses up a use. The passes are greedy, first
 * come first served, so they can leave a gap to fall back on a used choice
 * where another assignment would have found every gap a free one (a gap the
 * correct response gives several choices takes the first, which a later gap
 * may need, or keys that accept different alternatives in different gaps).
 *
 * Step 3 trusts the mapping to credit only pairings the interaction's
 * match-group allows; an item whose mapping credits a forbidden pairing is
 * the author's to keep consistent.
 */
function answerGaps(interaction: Element, itemDoc: Document, identifier: string, response: unknown): void {
  const correct = toStringList(getCorrectResponse(itemDoc, identifier));
  if (correct.length === 0) return;
  const mapping = getResponseMapping(itemDoc, identifier);

  const correctChoicesIn = (gap: string) => correct
    .map(splitDirectedPair)
    .filter((pair) => pair.target === gap)
    .map((pair) => pair.source);
  const belongs = (choice: string, gap: string) =>
    correctChoicesIn(gap).includes(choice) ||
    (mapping !== null && isAcceptedInGap(`${choice} ${gap}`, correct, mapping));

  const uses = new Map(
    Array.from(interaction.getElementsByTagName('*'))
      .filter((element) => GAP_CHOICES.has(element.tagName))
      .map((choice) => [choice.getAttribute('identifier') ?? '', usesOf(choice)])
  );
  const isFree = (choice: string) => (uses.get(choice) ?? 0) > 0;
  const use = (choice: string) => uses.set(choice, (uses.get(choice) ?? 0) - 1);

  // 1. The learner's correct and accepted placements claim their choices
  const filled = new Set<string>();
  for (const value of toStringList(response)) {
    const { source: choice, target: gap } = splitDirectedPair(value);
    if (gap && belongs(choice, gap)) {
      filled.add(gap);
      use(choice);
    }
  }

  const open = Array.from(interaction.getElementsByTagName('qti-gap'))
    .map((element) => ({ element, gap: element.getAttribute('identifier') ?? '' }))
    .filter(({ gap }) => correctChoicesIn(gap).length > 0 && !filled.has(gap));
  const answers = new Map<string, string>();
  const answer = (gap: string, choice: string | undefined) => {
    if (choice === undefined) return;
    answers.set(gap, choice);
    use(choice);
  };

  // 2. Each gap's own correct choice, while it is free
  for (const { gap } of open) answer(gap, correctChoicesIn(gap).find(isFree));

  // 3. Else a free choice the key accepts there
  for (const { gap } of open.filter(({ gap }) => !answers.has(gap))) {
    answer(gap, Array.from(uses.keys()).find((choice) => isFree(choice) && belongs(choice, gap)));
  }

  // 4. Else its own correct choice, though another gap uses it
  for (const { element, gap } of open) {
    element.setAttribute(KEY_ANSWER_ATTRIBUTE, answers.get(gap) ?? correctChoicesIn(gap)[0] ?? '');
  }
}

/**
 * The uses a gap choice allows: its match-max, which QTI 3 requires (a
 * non-negative integer, 0 meaning no limit). An invalid item without one
 * gets a single use.
 */
function usesOf(choice: Element): number {
  const matchMax = parseInt(choice.getAttribute('match-max') ?? '1', 10);
  return Number.isNaN(matchMax) ? 1 : matchMax === 0 ? Infinity : matchMax;
}
