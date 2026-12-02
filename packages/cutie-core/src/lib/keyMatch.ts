/* spell-checker: ignore hottext */
import { KEY_MATCH_ATTRIBUTE } from './content.js';
import {
  findMapEntry,
  getCorrectResponse,
  getResponseDeclaration,
  getResponseMapping,
  type ResponseMapping,
} from './responseDeclarations.js';

/**
 * Marks the controls holding a learner value the answer key accepts, so the
 * client can say "accepted answer" of a value the item's qti-mapping credits
 * like its correct response without being written in it (another case, an
 * alternative spelling, two effects in either order).
 *
 * Only the declarations are read: each response declaration's qti-mapping
 * and qti-correct-response, and the learner's response. Response processing
 * is never consulted, not even to see whether it maps the response: the mark
 * claims only what the declared answer key says, and an item that scores
 * some other way is the author's to keep consistent with its key.
 *
 * A learner value is accepted when it hits a map entry worth at least the
 * key value K: the most that a correct value it stands in for maps to, so
 * "accepted" always means the key gives the value at least what it gives any
 * correct value there. The correct values it stands in for:
 * - for a gap match (directedPair "choice gap"), those for the same gap, so
 *   each gap is judged on its own (in the rationale triads the cause maps to
 *   2 and each effect to 1 in either effect gap)
 * - otherwise, every correct value of the declaration.
 * No stamp when there is no mapping or correct response, when no correct
 * value hits an entry, when K isn't positive, or for a value that misses
 * every entry (the default value is never a match) or hits one below K.
 * Mapped values themselves are never sent.
 *
 * The attribute goes on the element that holds the value:
 * - qti-text-entry-interaction, qti-inline-choice-interaction: the interaction
 * - qti-choice-interaction, qti-hottext-interaction: the qti-simple-choice or
 *   qti-hottext with the value's identifier
 * - qti-gap-match-interaction: the qti-gap named in the pair
 *
 * Call only on the template of a finished attempt that shows the correct
 * response (see applyEvaluation).
 */
export function markKeyMatches(root: Element, itemDoc: Document, variables: Record<string, unknown>): void {
  for (const interaction of Array.from(root.getElementsByTagName('*'))) {
    const tag = interaction.tagName;
    if (!KEYED_INTERACTIONS.has(tag)) continue;

    const identifier = interaction.getAttribute('response-identifier');
    if (!identifier) continue;

    const accepted = acceptedValues(itemDoc, identifier, variables[identifier], tag === 'qti-gap-match-interaction');
    for (const value of accepted) {
      for (const holder of holdersOf(interaction, value)) {
        holder.setAttribute(KEY_MATCH_ATTRIBUTE, 'accepted');
      }
    }
  }
}

const KEYED_INTERACTIONS = new Set([
  'qti-text-entry-interaction',
  'qti-inline-choice-interaction',
  'qti-choice-interaction',
  'qti-hottext-interaction',
  'qti-gap-match-interaction',
]);

/**
 * The learner's values for a declaration that the answer key accepts.
 */
function acceptedValues(
  itemDoc: Document,
  identifier: string,
  response: unknown,
  byGap: boolean
): string[] {
  if (response === null || response === undefined) return [];
  if (!getResponseDeclaration(itemDoc, identifier)) return [];

  const mapping = getResponseMapping(itemDoc, identifier);
  const correct = toList(getCorrectResponse(itemDoc, identifier));
  if (!mapping || correct.length === 0) return [];

  return toList(response).filter((value) => {
    const entry = findMapEntry(value, mapping);
    if (!entry) return false;

    const standsFor = byGap ? correct.filter((c) => gapOf(c) === gapOf(value)) : correct;
    const key = keyValue(standsFor, mapping);
    return key !== null && entry.mappedValue >= key;
  });
}

/**
 * K: the most a correct value maps to, among those that hit an entry, or
 * null when none does or it isn't positive.
 */
function keyValue(correct: string[], mapping: ResponseMapping): number | null {
  const values = correct
    .map((value) => findMapEntry(value, mapping)?.mappedValue)
    .filter((value): value is number => value !== undefined);
  if (values.length === 0) return null;
  const key = Math.max(...values);
  return key > 0 ? key : null;
}

/**
 * The elements in an interaction holding a value.
 */
function holdersOf(interaction: Element, value: string): Element[] {
  switch (interaction.tagName) {
    case 'qti-text-entry-interaction':
    case 'qti-inline-choice-interaction':
      return [interaction];
    case 'qti-choice-interaction':
      return byIdentifier(interaction, 'qti-simple-choice', value);
    case 'qti-hottext-interaction':
      return byIdentifier(interaction, 'qti-hottext', value);
    case 'qti-gap-match-interaction': {
      const gap = gapOf(value);
      return gap ? byIdentifier(interaction, 'qti-gap', gap) : [];
    }
    default:
      return [];
  }
}

function byIdentifier(interaction: Element, tag: string, identifier: string): Element[] {
  return Array.from(interaction.getElementsByTagName(tag))
    .filter((element) => element.getAttribute('identifier') === identifier);
}

/** The gap of a directedPair "choice gap" value */
function gapOf(value: string): string | undefined {
  return value.trim().split(/\s+/)[1];
}

function toList(value: unknown): string[] {
  if (value === null || value === undefined) return [];
  return (Array.isArray(value) ? value : [value]).map(String);
}
