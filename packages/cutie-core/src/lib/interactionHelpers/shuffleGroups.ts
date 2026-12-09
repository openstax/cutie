import { generateShuffleOrder, type ShuffleItem } from '../../utils/shuffle.js';

/**
 * A set of an interaction's choices shuffled together: its order is made
 * when the attempt begins (see initializeState) and kept in the attempt
 * state, then applied to every template rendered from it (see
 * renderTemplate).
 */
export interface ShuffleGroup {
  /**
   * Which of the interaction's groups this is, when it has more than one
   * (see shuffleOrderKey)
   */
  set?: number;
  /** The choices to shuffle; those with fixed="true" keep their place */
  choices: Element[];
  /** Puts the group's choices in a shuffled order */
  reorder(order: string[]): void;
}

/**
 * The key of a group's order in the attempt state: the interaction's response
 * identifier, with the group's set index when it has one (RESPONSE_0,
 * RESPONSE_1, ...)
 */
export function shuffleOrderKey(responseIdentifier: string, group: ShuffleGroup): string {
  return group.set === undefined ? responseIdentifier : `${responseIdentifier}_${group.set}`;
}

/** A group of the given tag's elements under a parent, reordered within it */
export function childShuffleGroup(parent: Element, childTagName: string, set?: number): ShuffleGroup {
  return {
    set,
    choices: Array.from(parent.getElementsByTagName(childTagName)),
    reorder: (order) => reorderChildrenByIdentifier(parent, childTagName, order),
  };
}

/** A shuffled order of choices' identifiers, or null when none has one */
export function shuffledOrder(choices: Element[]): string[] | null {
  const items: ShuffleItem[] = [];
  for (const choice of choices) {
    const identifier = choice.getAttribute('identifier');
    if (identifier) items.push({ identifier, fixed: choice.getAttribute('fixed') === 'true' });
  }
  return items.length > 0 ? generateShuffleOrder(items) : null;
}

/**
 * Reorders child elements of a specific tag name according to the given identifier order.
 */
function reorderChildrenByIdentifier(
  parent: Element,
  childTagName: string,
  order: string[]
): void {
  const children = Array.from(parent.getElementsByTagName(childTagName));

  // Create a map of identifier to element
  const elementMap = new Map<string, Element>();
  for (const child of children) {
    const identifier = child.getAttribute('identifier');
    if (identifier) {
      elementMap.set(identifier, child);
    }
  }

  // Find the first child element to use as insertion point
  const firstChild = children[0];
  if (!firstChild) return;

  // Remove all choice elements
  for (const child of children) {
    parent.removeChild(child);
  }

  // Re-insert in the specified order
  const insertionPoint = firstChild.nextSibling;
  for (const identifier of order) {
    const element = elementMap.get(identifier);
    if (element) {
      if (insertionPoint) {
        parent.insertBefore(element, insertionPoint);
      } else {
        parent.appendChild(element);
      }
    }
  }
}

/**
 * Reorders the direct children of a parent that are choices, mixed with
 * other content, according to the given identifier order.
 */
export function reorderChildChoices(parent: Element, isChoice: (element: Element) => boolean, order: string[]): void {
  // Collect the choices
  const choices: Element[] = [];
  const childNodes = Array.from(parent.childNodes);

  for (const node of childNodes) {
    if (node.nodeType === 1 && isChoice(node as Element)) {
      choices.push(node as Element);
    }
  }

  if (choices.length === 0) return;

  // Create a map of identifier to element
  const elementMap = new Map<string, Element>();
  for (const choice of choices) {
    const identifier = choice.getAttribute('identifier');
    if (identifier) {
      elementMap.set(identifier, choice);
    }
  }

  // Find the position of the first choice
  const firstChoice = choices[0];
  const insertionPoint = firstChoice;

  // Remove all choices
  for (const choice of choices) {
    parent.removeChild(choice);
  }

  // Find the new insertion point (the element that was after the first choice, or the first child)
  let insertBefore: Node | null = null;
  for (const node of Array.from(parent.childNodes)) {
    if (node === insertionPoint) {
      insertBefore = node;
      break;
    }
  }
  // If the first choice was at the beginning, insert at the beginning
  if (!insertBefore) {
    insertBefore = parent.firstChild;
  }

  // Re-insert in the specified order
  for (const identifier of order) {
    const element = elementMap.get(identifier);
    if (element) {
      if (insertBefore) {
        parent.insertBefore(element, insertBefore);
      } else {
        parent.appendChild(element);
      }
    }
  }
}
