/**
 * match-group, as cutie reads it: the identifiers of the elements on the other
 * side that this element may be matched with. QTI 3 types it as an
 * IdentifierList and describes it as "a list of the identifiers for the
 * objects that can be matched with" the element (Information Model,
 * SimpleAssociableChoice, Gap and GapText match-group), but gives no example
 * and doesn't say how the two sides combine; this is cutie's reading.
 */

/**
 * An element that can be matched, as match-group sees it: its identifier and
 * its match-group identifiers (empty when it has none)
 */
export interface MatchGroupMember {
  identifier: string;
  matchGroups: ReadonlySet<string>;
}

/**
 * The identifiers in an element's match-group attribute
 */
export function parseMatchGroup(element: Element): string[] {
  return (element.getAttribute('match-group') ?? '').split(/\s+/).filter(Boolean);
}

/**
 * Whether match-group lets two elements pair: each side that has a
 * match-group must name the other; a side without one adds no restriction.
 * cutie-core rejects submitted pairs by the same rule (allowsPairing in
 * interactionHelpers/pairings.ts); keep the two in step.
 */
export function matchGroupsAllow(a: MatchGroupMember, b: MatchGroupMember): boolean {
  if (a.matchGroups.size > 0 && !a.matchGroups.has(b.identifier)) return false;
  if (b.matchGroups.size > 0 && !b.matchGroups.has(a.identifier)) return false;
  return true;
}
