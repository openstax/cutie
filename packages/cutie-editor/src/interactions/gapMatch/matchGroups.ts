import { Editor, Element, Node, Transforms } from 'slate';
import type { Path } from 'slate';
import type { QtiGapMatchInteraction } from '../../types.js';

/**
 * QTI has no vocabulary for labeling a word bank, so a word-bank heading is an
 * ordinary heading inside the interaction, tied by this custom data attribute
 * (QTI's extension point for behavior beyond the spec) to a gap: it titles the
 * bank of choices that fill that gap.
 */
export const BANK_HEADING_ATTRIBUTE = 'data-for-gap';

/**
 * Whether an XML element is a word-bank heading
 */
export function isBankHeading(element: globalThis.Element): boolean {
  return (
    /^h[1-6]$/.test(element.tagName.toLowerCase()) &&
    element.hasAttribute(BANK_HEADING_ATTRIBUTE)
  );
}

/**
 * Split a match-group attribute (an IdentifierList) into its identifiers
 */
export function parseMatchGroupAttribute(value: string | undefined): string[] {
  return (value ?? '').split(/\s+/).filter(Boolean);
}

function identifiersOf(interaction: QtiGapMatchInteraction, types: string[]): string[] {
  const identifiers: string[] = [];
  for (const [node] of Node.descendants(interaction)) {
    if (!Element.isElement(node) || !types.includes(node.type)) continue;
    const identifier = (node as { attributes?: { identifier?: string } }).attributes?.identifier;
    if (identifier) identifiers.push(identifier);
  }
  return identifiers;
}

/**
 * The identifiers of the interaction's choices (gap texts and gap images)
 */
export function getChoiceIdentifiers(interaction: QtiGapMatchInteraction): string[] {
  return identifiersOf(interaction, ['qti-gap-text', 'qti-gap-img']);
}

/**
 * The identifiers of the interaction's gaps, in content order
 */
export function getGapIdentifiers(interaction: QtiGapMatchInteraction): string[] {
  return identifiersOf(interaction, ['qti-gap']);
}

/**
 * The nearest gap-match interaction containing a path
 */
export function findGapMatchInteraction(
  editor: Editor,
  path: Path
): { interaction: QtiGapMatchInteraction; interactionPath: Path } | null {
  const entry = Editor.above<QtiGapMatchInteraction>(editor, {
    at: path,
    match: (n) => Element.isElement(n) && n.type === 'qti-gap-match-interaction',
  });
  return entry ? { interaction: entry[0], interactionPath: entry[1] } : null;
}

const CHOICE_TYPES = ['qti-gap-text', 'qti-gap-img'];
const GAP_TYPES = ['qti-gap'];

/**
 * Rewrite every match-group on the other side that names an identifier. A
 * choice's match-group names gaps and a gap's names choices, so when a gap's
 * identifier changes, the choices that name it change with it, and the other
 * way round. `next` null drops the identifier; a match-group left empty is
 * removed, so that element is unrestricted.
 */
function rewriteMatchGroupReferences(
  editor: Editor,
  interactionPath: Path,
  side: 'choice' | 'gap',
  identifier: string,
  next: string | null
): void {
  const otherTypes = side === 'gap' ? CHOICE_TYPES : GAP_TYPES;
  const interaction = Node.get(editor, interactionPath) as QtiGapMatchInteraction;
  Editor.withoutNormalizing(editor, () => {
    for (const [node, nodePath] of Node.descendants(interaction)) {
      if (!Element.isElement(node) || !otherTypes.includes(node.type)) continue;
      const attributes = (node as { attributes: Record<string, string | undefined> }).attributes;
      const current = parseMatchGroupAttribute(attributes['match-group']);
      if (!current.includes(identifier)) continue;

      const rewritten = current.flatMap((item) => (item !== identifier ? [item] : next ? [next] : []));
      const updated = { ...attributes };
      if (rewritten.length > 0) {
        updated['match-group'] = rewritten.join(' ');
      } else {
        delete updated['match-group'];
      }
      Transforms.setNodes(editor, { attributes: updated } as Partial<Node>, {
        at: [...interactionPath, ...nodePath],
      });
    }
  });
}

/**
 * Follow a choice's or gap's identifier change in the other side's
 * match-groups. Skipped while the identifier is empty (being retyped), since
 * an empty identifier can't be named.
 */
export function renameMatchGroupReferences(
  editor: Editor,
  interactionPath: Path,
  side: 'choice' | 'gap',
  from: string,
  to: string
): void {
  if (!from || !to || from === to) return;
  rewriteMatchGroupReferences(editor, interactionPath, side, from, to);
}

/**
 * Drop a deleted choice or gap from the other side's match-groups
 */
export function removeMatchGroupReferences(
  editor: Editor,
  interactionPath: Path,
  side: 'choice' | 'gap',
  identifier: string
): void {
  if (!identifier) return;
  rewriteMatchGroupReferences(editor, interactionPath, side, identifier, null);
}
