import { splitDirectedPair } from '../utils/typeParser.js';
import { KEY_MATCH_ATTRIBUTE } from './content.js';
import type { Credits } from './interactionHelpers/keyAnswers.js';
import { interactionHooks, interactionsIn } from './interactions/index.js';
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
 * The attribute goes on the element that holds the value (each
 * interaction's keyHolders: the interaction, or the choice or slot the
 * value names). Empty, it credits the one value its element holds. An
 * element that holds several values, some credited and some not, lists the
 * credited ones instead.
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
 * - for a directedPair whose target is a slot (an interaction keyedByTarget,
 *   such as gap match "choice gap"), those for the same target, so each
 *   target is judged on its own (in the rationale triads the cause maps to 2
 *   and each effect to 1 in either effect gap)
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
  for (const { interaction, hooks, responseIdentifier: identifier } of interactionsIn(root)) {
    if (!hooks.keyHolders) continue;

    const credits = keyCredits(itemDoc, identifier, interaction);
    if (!credits) continue;

    const listed = new Map<Element, string[]>();
    for (const value of responseValues(variables[identifier]).filter(credits)) {
      const { holders: elements, listing } = hooks.keyHolders(interaction, String(value));
      for (const holder of elements) {
        if (listing === undefined) holder.setAttribute(KEY_MATCH_ATTRIBUTE, '');
        else listed.set(holder, [...(listed.get(holder) ?? []), listing]);
      }
    }
    for (const [holder, values] of listed) holder.setAttribute(KEY_MATCH_ATTRIBUTE, values.join(' '));
  }
}

/**
 * Whether the answer key credits a value of a declaration (see
 * markKeyMatches): one of its correct values, or one its mapping accepts in
 * their place. Takes the value as response processing stored it, so it is
 * compared exactly as scoring compares it. Null when the declaration has no
 * correct response, so nothing is credited. Shared with markKeyAnswers, so
 * an answer core suggests is one it would also mark.
 */
export function keyCredits(itemDoc: Document, identifier: string, interaction: Element): Credits | null {
  const correct = getCorrectResponse(itemDoc, identifier);
  if (!getResponseDeclaration(itemDoc, identifier) || correct === null) return null;
  const correctValues = responseValues(correct);
  const correctStrings = correctValues.map(String);
  const mapping = getResponseMapping(itemDoc, identifier);
  const byTarget = interactionHooks(interaction)?.keyedByTarget ?? false;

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
