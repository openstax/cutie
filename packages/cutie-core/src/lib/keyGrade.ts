import { KEY_MATCH_ATTRIBUTE, KEY_MISMATCH_ATTRIBUTE, KEY_PARTIAL_ATTRIBUTE } from './content.js';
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
 * How a learner's value compares with the answer key in its own place (a
 * choice, a gap, a match target, an inline control):
 * - `correct`: the best the key gives there
 * - `partial`: above the worst and below the best
 * - `incorrect`: the worst
 * It is not the item's score: response processing is never consulted.
 */
export type KeyGrade = 'correct' | 'partial' | 'incorrect';

/** A value's grade (see keyGrades), or null when the key can't grade it */
export type Grades = (value: unknown) => KeyGrade | null;

/** The attribute that stamps each grade on the element holding the value */
const GRADE_ATTRIBUTES: Record<KeyGrade, string> = {
  correct: KEY_MATCH_ATTRIBUTE,
  partial: KEY_PARTIAL_ATTRIBUTE,
  incorrect: KEY_MISMATCH_ATTRIBUTE,
};

/**
 * Stamps each learner value with how it compares with the answer key in its
 * own place (see keyGrades), so the client can mark it without judging it
 * itself: data-cutie-key-match on a correct value, data-cutie-key-partial on
 * a partially correct one, data-cutie-key-mismatch on an incorrect one. A
 * value the key can't grade gets none, and the client marks nothing.
 *
 * The attributes go on the element that holds the value (each
 * interaction's keyHolders: the interaction, or the choice or slot the value
 * names). Empty, an attribute grades the one value its element holds. An
 * element that holds several values (a match target) lists, in each
 * attribute, the values with that grade.
 *
 * The grades are about each value in its place, not about the item: the
 * item verdict is the only statement on the item's score. A gated or offset
 * score can give an item 0 while some of its values are correct.
 *
 * Call only on the template of a finished attempt that shows the correct
 * response (see applyEvaluation).
 */
export function markKeyGrades(root: Element, itemDoc: Document, variables: Record<string, unknown>): void {
  for (const { interaction, hooks, responseIdentifier: identifier } of interactionsIn(root)) {
    if (!hooks.keyHolders) continue;

    const grades = keyGrades(itemDoc, identifier, interaction);
    if (!grades) continue;

    const listed = new Map<string, Map<Element, string[]>>();
    for (const value of responseValues(variables[identifier])) {
      const grade = grades(value);
      if (!grade) continue;

      const attribute = GRADE_ATTRIBUTES[grade];
      const { holders, listing } = hooks.keyHolders(interaction, String(value));
      for (const holder of holders) {
        if (listing === undefined) {
          holder.setAttribute(attribute, '');
          continue;
        }
        const lists = listed.get(attribute) ?? new Map<Element, string[]>();
        lists.set(holder, [...(lists.get(holder) ?? []), listing]);
        listed.set(attribute, lists);
      }
    }
    for (const [attribute, lists] of listed) {
      for (const [holder, values] of lists) holder.setAttribute(attribute, values.join(' '));
    }
  }
}

/**
 * Grades a learner's value of a declaration against the answer key in its
 * own place. Only the declarations are read: the declaration's
 * qti-correct-response and qti-mapping. Response processing is never
 * consulted, not even to see whether it maps the response: the grade claims
 * only what the declared answer key says, and an item that scores some other
 * way is the author's to keep consistent with its key.
 *
 * - A value that is one of the correct response's values, compared exactly
 *   as scoring compares them (compareResponseValues: by base type, a formula
 *   as math), is correct.
 * - Without a mapping, any other value is incorrect.
 * - With a mapping, a value is graded by what it maps to, against the key
 *   value K and the bottom (see gradeMapped).
 *
 * Null when the declaration has no correct response, so nothing is graded.
 * Takes the value as response processing stored it.
 */
export function keyGrades(itemDoc: Document, identifier: string, interaction: Element): Grades | null {
  const correct = getCorrectResponse(itemDoc, identifier);
  if (!getResponseDeclaration(itemDoc, identifier) || correct === null) return null;
  const correctValues = responseValues(correct);
  const correctStrings = correctValues.map(String);
  const mapping = getResponseMapping(itemDoc, identifier);
  const alternativesOf = interactionHooks(interaction)?.alternatives;

  return (value) => {
    if (correctValues.some((key) => compareResponseValues(itemDoc, identifier, value, key))) return 'correct';
    if (!mapping) return 'incorrect';
    if (!alternativesOf) return null;

    const text = String(value);
    const alternatives = alternativesOf(interaction, text);
    const standsFor = alternatives === null
      ? correctStrings
      : correctStrings.filter((key) => alternatives.some((alternative) => sameValue(alternative, key)));
    return gradeMapped(text, standsFor, alternatives, mapping);
  };
}

/**
 * Whether the answer key gives full credit to a value: it grades it correct
 * (see keyGrades). Null when nothing is graded.
 */
export function keyCredits(itemDoc: Document, identifier: string, interaction: Element): Credits | null {
  const grades = keyGrades(itemDoc, identifier, interaction);
  return grades && ((value) => grades(value) === 'correct');
}

/**
 * Grades a value by what the mapping gives it, against the range the mapping
 * allows in its place:
 * - the key value K is the most that a correct value it stands in for maps
 *   to (its entry's value, or the default value when it hits none);
 * - the bottom is the least that any value could get there, or 0 when that
 *   is higher: a value at 0 or below earns nothing.
 *
 * A value that hits an entry worth at least K is correct. Otherwise one at
 * or below the bottom is incorrect, and one between the bottom and K is
 * partially correct. The mapping's lower and upper bounds play no part:
 * they clamp the total, not a single entry.
 *
 * No grade when K isn't positive (the key gives a correct value nothing, so
 * there's no range to read) or for a value that hits no entry when the
 * default value is at least K (the default never makes a value correct, and
 * one that pays as much as K can't be called less).
 *
 * @param alternatives - Every value that could stand in the value's place
 *   (see InteractionHooks.alternatives), or null when any value could
 */
function gradeMapped(value: string, standsFor: string[], alternatives: string[] | null, mapping: ResponseMapping): KeyGrade | null {
  const key = keyValue(standsFor, mapping);
  if (key === null) return null;

  const entry = findMapEntry(value, mapping);
  if (!entry && mapping.defaultValue >= key) return null;
  const mapped = mappedValue(value, mapping);
  if (mapped >= key) return 'correct';

  const reachable = alternatives === null
    ? [mapping.defaultValue, ...mapping.entries.map((each) => each.mappedValue)]
    : alternatives.map((alternative) => mappedValue(alternative, mapping));
  const bottom = Math.max(0, Math.min(mapped, ...reachable));
  return mapped <= bottom ? 'incorrect' : 'partial';
}

/**
 * K: the most a correct value maps to, or null when there is none or it
 * isn't positive.
 */
function keyValue(correct: string[], mapping: ResponseMapping): number | null {
  if (correct.length === 0) return null;
  const key = Math.max(...correct.map((value) => mappedValue(value, mapping)));
  return key > 0 ? key : null;
}

/** What a value maps to: its entry's value, or the default value when it hits none */
function mappedValue(value: string, mapping: ResponseMapping): number {
  return findMapEntry(value, mapping)?.mappedValue ?? mapping.defaultValue;
}

/** Whether two values are the same, however their parts are spaced ("A  G1" and "A G1") */
function sameValue(a: string, b: string): boolean {
  return a.trim().split(/\s+/).join(' ') === b.trim().split(/\s+/).join(' ');
}

/** A variable's values as stored, one for a single value, none for null */
function responseValues(value: unknown): unknown[] {
  if (value === null || value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}
