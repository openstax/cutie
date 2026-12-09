/* spell-checker: ignore hottext */
import { splitDirectedPair, toStringList } from '../utils/typeParser.js';
import { KEY_MATCH_ATTRIBUTE } from './content.js';
import {
  compareResponseValues,
  findMapEntry,
  getCorrectResponse,
  getResponseDeclaration,
  getResponseMapping,
  type ResponseMapping,
} from './responseDeclarations.js';

/**
 * Marks the controls holding a learner value the answer key gives full
 * credit where the client can't tell that from the correct response by
 * itself (data-cutie-key-match). The wire half of the contract (the client
 * half, how each interaction reads it: see the client's KeyMatch):
 * - `correct`, on a text entry only: the learner's value, as stored, is one
 *   of the correct response's values, compared exactly as scoring compares
 *   them (compareResponseValues: by base type, a formula as math). Text
 *   needs core's comparison. Inline choice and gap are correct by
 *   membership in the correct response, which the client checks itself
 *   (see the client's identifierKeyMatch), and so are options (choice,
 *   hottext): none of them gets a `correct` stamp.
 * - `accepted`, on any keyed interaction: the value isn't correct, but the
 *   item's qti-mapping credits it like its correct response without it
 *   being written there (another case, an alternative spelling, two effects
 *   in either order). Never on a correct value.
 *
 * Only the declarations are read: each response declaration's qti-mapping
 * and qti-correct-response, and the learner's response. Response processing
 * is never consulted, not even to see whether it maps the response: the mark
 * claims only what the declared answer key says, and an item that scores
 * some other way is the author's to keep consistent with its key.
 *
 * A learner value is accepted when it hits a map entry worth at least the
 * key value K: the most that a correct value it stands in for maps to (its
 * entry's value, or the mapping's default value when it hits none), so
 * "accepted" always means the key gives the value at least what it gives any
 * correct value there. The correct values it stands in for:
 * - for a gap match (directedPair "choice gap"), those for the same gap, so
 *   each gap is judged on its own (in the rationale triads the cause maps to
 *   2 and each effect to 1 in either effect gap)
 * - otherwise, every correct value of the declaration.
 * No `accepted` stamp when there is no mapping or correct response, when K
 * isn't positive, or for a value that misses every entry (the default value
 * never makes a learner value a match) or hits one below K. Mapped values
 * themselves are never sent.
 *
 * The attribute goes on the element that holds the value (only text entry
 * gets `correct`):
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

    const response = variables[identifier];
    // A correct value is never "accepted"; only a text entry's is stamped "correct"
    const correct = correctValues(itemDoc, identifier, response);
    const accepted = acceptedValues(itemDoc, identifier, response, tag === 'qti-gap-match-interaction')
      .filter((value) => !correct.includes(value));
    const stamped = tag === 'qti-text-entry-interaction' ? correct : [];
    for (const [values, stamp] of [[accepted, 'accepted'], [stamped, 'correct']] as const) {
      for (const value of values) {
        for (const holder of holdersOf(interaction, value)) holder.setAttribute(KEY_MATCH_ATTRIBUTE, stamp);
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
 * The learner's values for a declaration that are among its correct
 * response's values: the stored values, typed as response processing left
 * them, compared exactly as scoring compares them (no parsing or trimming
 * here, so the stamp never disagrees with the score).
 */
function correctValues(itemDoc: Document, identifier: string, response: unknown): string[] {
  const correct = getCorrectResponse(itemDoc, identifier);
  if (!getResponseDeclaration(itemDoc, identifier) || correct === null || response === null || response === undefined) return [];
  const correctList = Array.isArray(correct) ? correct : [correct];
  const responseList = Array.isArray(response) ? response : [response];
  return responseList
    .filter((value) => correctList.some((key) => compareResponseValues(itemDoc, identifier, value, key)))
    .map(String);
}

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
  const correct = toStringList(getCorrectResponse(itemDoc, identifier));
  if (!mapping || correct.length === 0) return [];

  return toStringList(response).filter((value) =>
    byGap ? isAcceptedInGap(value, correct, mapping) : isAccepted(value, correct, mapping)
  );
}

/**
 * Whether the answer key accepts a gap match's directedPair "choice gap" in
 * its gap: judged against the correct values for the same gap only (see
 * markKeyMatches). Shared with markKeyAnswers, so an answer core suggests is
 * one it would also mark accepted.
 */
export function isAcceptedInGap(pair: string, correct: string[], mapping: ResponseMapping): boolean {
  const gap = splitDirectedPair(pair).target;
  return isAccepted(pair, correct.filter((value) => splitDirectedPair(value).target === gap), mapping);
}

/**
 * Whether the answer key accepts a value in place of the correct values it
 * stands in for: it hits a map entry worth at least their key value K.
 */
function isAccepted(value: string, standsFor: string[], mapping: ResponseMapping): boolean {
  const entry = findMapEntry(value, mapping);
  if (!entry) return false;
  const key = keyValue(standsFor, mapping);
  return key !== null && entry.mappedValue >= key;
}

/**
 * K: the most a correct value maps to (its entry's value, or the mapping's
 * default value when it hits none), or null when there is none or it isn't
 * positive.
 */
function keyValue(correct: string[], mapping: ResponseMapping): number | null {
  if (correct.length === 0) return null;
  const key = Math.max(...correct.map((value) => findMapEntry(value, mapping)?.mappedValue ?? mapping.defaultValue));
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
      const gap = splitDirectedPair(value).target;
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
