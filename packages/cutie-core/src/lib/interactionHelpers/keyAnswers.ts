import { splitDirectedPair } from '../../utils/typeParser.js';
import { usesOf } from './pairings.js';

/**
 * Picks of the answer to show where a learner's credited values leave
 * something out (see markKeyAnswers).
 */

/** Whether the answer key credits a value (see keyCredits) */
export type Credits = (value: unknown) => boolean;

/**
 * An interaction that holds a set of chosen options: each correct value
 * stands for one option the answer needs; each credited option chosen (correct or accepted) fills one, and the rest are shown as
 * the correct options not chosen, in the correct response's order. An
 * option is used once, so a correct one not chosen is always free.
 */
export function answerOptions(
  interaction: Element,
  correct: string[],
  response: string[],
  credits: Credits
): Map<Element, string[]> {
  const needed = unique(correct);
  const missing = needed.length - response.filter(credits).length;
  const shown = needed.filter((value) => !response.includes(value)).slice(0, Math.max(0, missing));
  return new Map([[interaction, shown]]);
}

export interface Target {
  element: Element;
  /** How many choices it holds at most */
  holds: number;
}

/**
 * An interaction that pairs choices with targets, as directedPairs "choice
 * target", each target holding up to `holds` choices. A target needs as many choices as its correct pairs,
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
export function answerTargets(
  choices: Element[],
  targets: Target[],
  correct: string[],
  response: string[],
  credits: Credits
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
