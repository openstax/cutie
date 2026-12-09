/* spell-checker: ignore hottext */
import { splitDirectedPair } from '../utils/typeParser.js';
import { KEY_MATCH_ATTRIBUTE } from './content.js';
import { byIdentifier, gaps, matchSets } from './interactionParts.js';
import {
  compareResponseValues,
  findMapEntry,
  getCorrectResponse,
  getResponseDeclaration,
  getResponseMapping,
  type ResponseMapping,
} from './responseDeclarations.js';

/**
 * Marks the learner values the answer key gives full credit
 * (data-cutie-key-match), so the client can show them as correct without
 * judging them itself: a value is credited when it is one of the correct
 * response's values, compared exactly as scoring compares them
 * (compareResponseValues: by base type, a formula as math), or when the
 * item's qti-mapping accepts it in their place (another case, an
 * alternative spelling, two effects in either order). The client doesn't
 * tell the two apart: both are shown as correct.
 *
 * The attribute goes on the element that holds the value:
 * - qti-text-entry-interaction, qti-inline-choice-interaction: the interaction
 * - qti-choice-interaction, qti-hottext-interaction: the qti-simple-choice or
 *   qti-hottext with the value's identifier
 * - qti-gap-match-interaction: the qti-gap named in the pair
 * - qti-match-interaction: the target named in the pair
 * Empty, it credits the one value its element holds. A match target can
 * hold several pairs, some credited and some not, so its stamp lists the
 * sources of its credited pairs instead.
 *
 * Only the declarations are read: each response declaration's qti-mapping
 * and qti-correct-response, and the learner's response. Response processing
 * is never consulted, not even to see whether it maps the response: the mark
 * claims only what the declared answer key says, and an item that scores
 * some other way is the author's to keep consistent with its key.
 *
 * A value is accepted when it hits a map entry worth at least the key value
 * K: the most that a correct value it stands in for maps to (its entry's
 * value, or the mapping's default value when it hits none), so "accepted"
 * always means the key gives the value at least what it gives any correct
 * value there. The correct values it stands in for:
 * - for a directedPair whose target is a slot (gap match "choice gap",
 *   match "source target"), those for the same target, so each target is
 *   judged on its own (in the rationale triads the cause maps to 2 and each
 *   effect to 1 in either effect gap)
 * - otherwise, every correct value of the declaration.
 * Nothing is accepted when there is no mapping or correct response, when K
 * isn't positive, or for a value that misses every entry (the default value
 * never makes a value a match) or hits one below K. Mapped values themselves
 * are never sent.
 *
 * Call only on the template of a finished attempt that shows the correct
 * response (see applyEvaluation).
 */
export function markKeyMatches(root: Element, itemDoc: Document, variables: Record<string, unknown>): void {
  for (const interaction of Array.from(root.getElementsByTagName('*'))) {
    const holders = KEY_HOLDERS[interaction.tagName];
    const identifier = interaction.getAttribute('response-identifier');
    if (!holders || !identifier) continue;

    const credits = keyCredits(itemDoc, identifier, interaction.tagName);
    if (!credits) continue;

    const listed = new Map<Element, string[]>();
    for (const value of responseValues(variables[identifier]).filter(credits)) {
      const { holders: elements, listing } = holders(interaction, String(value));
      for (const holder of elements) {
        if (listing === undefined) holder.setAttribute(KEY_MATCH_ATTRIBUTE, '');
        else listed.set(holder, [...(listed.get(holder) ?? []), listing]);
      }
    }
    for (const [holder, values] of listed) holder.setAttribute(KEY_MATCH_ATTRIBUTE, values.join(' '));
  }
}

/**
 * The elements holding a value, and what a holder's stamp lists for it:
 * undefined when the holder holds that one value alone
 */
type KeyHolders = (interaction: Element, value: string) => { holders: Element[]; listing?: string };

const KEY_HOLDERS: Record<string, KeyHolders> = {
  'qti-text-entry-interaction': (interaction) => ({ holders: [interaction] }),
  'qti-inline-choice-interaction': (interaction) => ({ holders: [interaction] }),
  'qti-choice-interaction': (interaction, value) => ({
    holders: byIdentifier(Array.from(interaction.getElementsByTagName('qti-simple-choice')), value),
  }),
  'qti-hottext-interaction': (interaction, value) => ({
    holders: byIdentifier(Array.from(interaction.getElementsByTagName('qti-hottext')), value),
  }),
  'qti-gap-match-interaction': (interaction, value) => ({
    holders: byIdentifier(gaps(interaction), splitDirectedPair(value).target),
  }),
  'qti-match-interaction': (interaction, value) => {
    const { source, target } = splitDirectedPair(value);
    return { holders: byIdentifier(matchSets(interaction)?.targets ?? [], target), listing: source };
  },
};

/** Interactions whose directedPair values are judged at their target (see markKeyMatches) */
const BY_TARGET = new Set(['qti-gap-match-interaction', 'qti-match-interaction']);

/**
 * Whether the answer key credits a value of a declaration (see
 * markKeyMatches): one of its correct values, or one its mapping accepts in
 * their place. Takes the value as response processing stored it, so it is
 * compared exactly as scoring compares it. Null when the declaration has no
 * correct response, so nothing is credited. Shared with markKeyAnswers, so
 * an answer core suggests is one it would also mark.
 */
export function keyCredits(itemDoc: Document, identifier: string, interactionTag: string): ((value: unknown) => boolean) | null {
  const correct = getCorrectResponse(itemDoc, identifier);
  if (!getResponseDeclaration(itemDoc, identifier) || correct === null) return null;
  const correctValues = responseValues(correct);
  const correctStrings = correctValues.map(String);
  const mapping = getResponseMapping(itemDoc, identifier);
  const byTarget = BY_TARGET.has(interactionTag);

  return (value) => {
    if (correctValues.some((key) => compareResponseValues(itemDoc, identifier, value, key))) return true;
    if (!mapping) return false;
    const text = String(value);
    const target = splitDirectedPair(text).target;
    const standsFor = byTarget
      ? correctStrings.filter((key) => splitDirectedPair(key).target === target)
      : correctStrings;
    return isAccepted(text, standsFor, mapping);
  };
}

/** A variable's values as stored, one for a single value, none for null */
function responseValues(value: unknown): unknown[] {
  if (value === null || value === undefined) return [];
  return Array.isArray(value) ? value : [value];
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
