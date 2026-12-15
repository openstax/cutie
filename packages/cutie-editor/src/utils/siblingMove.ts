import { Element, Node, Path, Transforms } from 'slate';
import type { Ancestor, Editor } from 'slate';

export type SiblingDirection = 'previous' | 'next';

/**
 * Index of the nearest sibling of `index` in `direction` that is an element
 * accepted by `isPeer`, or undefined if there is none. Text nodes and
 * elements `isPeer` rejects are skipped.
 */
function adjacentPeerIndex(
  parent: Ancestor,
  index: number,
  direction: SiblingDirection,
  isPeer: (el: Element) => boolean,
): number | undefined {
  const step = direction === 'next' ? 1 : -1;
  for (let i = index + step; i >= 0 && i < parent.children.length; i += step) {
    const node = parent.children[i];
    if (Element.isElement(node) && isPeer(node)) return i;
  }
  return undefined;
}

/**
 * Whether the node at `index` has a peer sibling in `direction` to move past.
 * Text nodes and elements `isPeer` rejects don't count.
 */
export function canMovePastPeer(
  parent: Ancestor,
  index: number,
  direction: SiblingDirection,
  isPeer: (el: Element) => boolean,
): boolean {
  return adjacentPeerIndex(parent, index, direction, isPeer) !== undefined;
}

/**
 * Move the node at `path` past its nearest peer sibling in `direction`; does
 * nothing at either end. Slate's `to` is the node's path after the move, so
 * moving to the peer's index puts the node just before the peer (previous) or
 * just after it (next). Non-peer siblings between the node and its peer end up
 * on the far side of the moved node, so moving down then up doesn't always
 * restore the original order: [P, C1, X, C2] -> C1 next -> [P, X, C2, C1].
 */
export function moveNodePastPeer(
  editor: Editor,
  path: Path,
  direction: SiblingDirection,
  isPeer: (el: Element) => boolean,
): void {
  const parentPath = Path.parent(path);
  const parent = Node.get(editor, parentPath) as Ancestor;
  const target = adjacentPeerIndex(parent, path[path.length - 1], direction, isPeer);
  if (target === undefined) return;
  Transforms.moveNodes(editor, { at: path, to: [...parentPath, target] });
}
