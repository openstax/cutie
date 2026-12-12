import { splitDirectedPair } from '../../utils/typeParser.js';

/**
 * Interactions whose response pairs choices with the places they go
 * (directedPair "source target"): what pairings may be made, and how often
 * a choice may be used.
 */

/** A place choices are paired with, such as a gap or a match target */
export interface Target {
  element: Element;
  /** How many choices it holds at most */
  holds: number;
  /** What the interaction calls it in messages, such as "Gap" */
  noun: string;
}

/**
 * The pairings a learner may make between two sets: every source and target
 * that each allow the other. A `match-group` lists the identifiers its element
 * may be matched with; without one, an element may be matched with any
 * (QTI 3 Information Model, SimpleAssociableChoice, Gap and GapText `match-group`).
 */
export function countPairings(sources: Element[], targets: Element[]): number {
  let pairings = 0;
  for (const source of sources) {
    for (const target of targets) {
      if (allowsMatch(source, target) && allowsMatch(target, source)) pairings++;
    }
  }
  return pairings;
}

/**
 * The pairings a learner may make at the target of a pairing: each source
 * that may go there, as "source target". None when the target isn't one of
 * the targets.
 */
export function pairingsAt(sources: Element[], targets: Element[], pairing: string): string[] {
  const { target: identifier } = splitDirectedPair(pairing);
  const target = targets.find((element) => element.getAttribute('identifier') === identifier);
  if (!target) return [];
  return sources
    .filter((source) => allowsMatch(source, target) && allowsMatch(target, source))
    .map((source) => `${source.getAttribute('identifier') ?? ''} ${identifier}`);
}

function allowsMatch(element: Element, other: Element): boolean {
  const matchGroup = element.getAttribute('match-group')?.trim();
  if (!matchGroup) return true;
  return matchGroup.split(/\s+/).includes(other.getAttribute('identifier') ?? '');
}

/**
 * The uses a choice allows: its match-max, which QTI 3 requires on associable
 * choices (a non-negative integer, 0 meaning no limit). An invalid item
 * without one gets a single use.
 */
export function usesOf(choice: Element): number {
  const matchMax = parseInt(choice.getAttribute('match-max') ?? '1', 10);
  return Number.isNaN(matchMax) ? 1 : matchMax === 0 ? Infinity : matchMax;
}
