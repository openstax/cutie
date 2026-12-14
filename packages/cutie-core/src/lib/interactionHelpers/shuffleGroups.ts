import { generateShuffleOrder, type ShuffleItem } from '../../utils/shuffle.js';

/**
 * A set of an interaction's choices shuffled together: its order is made
 * when the attempt begins (see initializeState) and kept in the attempt
 * state, then applied to every template rendered from it by renderTemplate,
 * with reorderInPlace.
 */
export interface ShuffleGroup {
  /**
   * Which of the interaction's groups this is, when it has more than one
   * (see shuffleOrderKey)
   */
  set?: number;
  /** The choices to shuffle; those with fixed="true" keep their place */
  choices: Element[];
}

/**
 * The key of a group's order in the attempt state: the interaction's response
 * identifier, with the group's set index when it has one (RESPONSE_0,
 * RESPONSE_1, ...)
 */
export function shuffleOrderKey(responseIdentifier: string, group: ShuffleGroup): string {
  return group.set === undefined ? responseIdentifier : `${responseIdentifier}_${group.set}`;
}

/** A group of the given tag's elements under a parent */
export function childShuffleGroup(parent: Element, childTagName: string, set?: number): ShuffleGroup {
  return { set, choices: Array.from(parent.getElementsByTagName(childTagName)) };
}

/**
 * The choices that take part in a shuffle, in document order: those with an
 * identifier. Orders are positions over this list, so shuffledOrder and
 * reorderInPlace must both use it.
 */
function orderedChoices(choices: Element[]): Element[] {
  return choices.filter((choice) => choice.getAttribute('identifier'));
}

/** A shuffled order of choices' identifiers, or null when none has one */
export function shuffledOrder(choices: Element[]): string[] | null {
  const items: ShuffleItem[] = orderedChoices(choices).map((choice) => ({
    identifier: choice.getAttribute('identifier')!,
    fixed: choice.getAttribute('fixed') === 'true',
  }));
  return items.length > 0 ? generateShuffleOrder(items) : null;
}

/**
 * Puts choices in the given identifier order, each one in the place of the
 * choice it replaces, so other content and fixed choices stay where they are.
 * Choices without an identifier aren't ordered and stay put.
 *
 * The order is positional over the identified choices: its i-th entry goes in
 * the i-th choice's place. It is expected to come from shuffledOrder, which
 * keeps each fixed choice at its own index, so fixed choices aren't pinned
 * here.
 */
export function reorderInPlace(choices: Element[], order: string[]): void {
  const slots = orderedChoices(choices);
  const document = slots[0]?.ownerDocument;
  if (!document) return;

  const byIdentifier = new Map(slots.map((choice) => [choice.getAttribute('identifier'), choice]));
  // A Set, so a repeated identifier in a stored order can't place one choice twice and lose another
  const ordered = new Set(order.flatMap((identifier) => byIdentifier.get(identifier) ?? []));
  // Choices the order doesn't name (none, normally) keep their document order at the end
  for (const choice of slots) ordered.add(choice);
  const placed = [...ordered];

  // Mark every slot first, so moving one choice doesn't disturb another's slot
  // (xmldom 0.8 has no replaceWith)
  const markers = slots.map((choice) => {
    const marker = document.createTextNode('');
    choice.parentNode!.replaceChild(marker, choice);
    return marker;
  });
  markers.forEach((marker, index) => marker.parentNode!.replaceChild(placed[index], marker));
}
