/**
 * The parts of an interaction's body that hold or offer its values: the
 * choices a learner places and the places they go.
 */

/** A gap match's choices, qti-gap-text and qti-gap-img, in document order */
export function gapChoices(interaction: Element): Element[] {
  return Array.from(interaction.getElementsByTagName('*'))
    .filter((element) => element.tagName === 'qti-gap-text' || element.tagName === 'qti-gap-img');
}

/** A gap match's gaps, in document order */
export function gaps(interaction: Element): Element[] {
  return Array.from(interaction.getElementsByTagName('qti-gap'));
}

/**
 * A match interaction's sources and targets: the choices of its first and
 * second qti-simple-match-set (a directedPair is "source target"). Null when
 * it doesn't have both sets.
 */
export function matchSets(interaction: Element): { sources: Element[]; targets: Element[] } | null {
  const [sources, targets] = Array.from(interaction.getElementsByTagName('qti-simple-match-set'))
    .map((set) => Array.from(set.getElementsByTagName('qti-simple-associable-choice')));
  return sources && targets ? { sources, targets } : null;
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

export function byIdentifier(elements: Element[], identifier: string): Element[] {
  return elements.filter((element) => element.getAttribute('identifier') === identifier);
}
