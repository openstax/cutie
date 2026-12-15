import { finiteNumber } from '../utils/typeParser.js';
import { inferResponseMaxScore } from './deriveMaxScore.js';
import {
  compareResponseValues,
  getAreaMapping,
  getCorrectResponse,
  getResponseDeclaration,
  getResponseMapping,
  mapResponse,
  mapResponsePoint,
} from './responseDeclarations.js';

/**
 * How a single response was judged.
 */
export type ResponseEvaluation = 'correct' | 'incorrect' | 'partial';

/**
 * Judges one response variable against its own declaration, using the same
 * machinery response processing scores with:
 *
 * 1. A mapping (qti-mapping or qti-area-mapping) with a full-credit value (see
 *    getResponseFullCredit): a response mapped to at least that value is
 *    `correct`, one mapped to nothing is `incorrect`, anything between is
 *    `partial`. One mapped to NaN (by a malformed mapped value or default)
 *    can't be judged by the mapping, so the next rule applies.
 * 2. Otherwise a correct response: a match is `correct`, anything else `incorrect`.
 * 3. Neither: `null`, the response cannot be judged on its own.
 *
 * The declaration is taken at face value; items whose response processing
 * combines several responses still get a verdict per response.
 */
export function evaluateResponse(
  itemDoc: Document,
  identifier: string,
  variables: Record<string, unknown>
): ResponseEvaluation | null {
  if (!getResponseDeclaration(itemDoc, identifier)) return null;

  const fullCredit = getResponseFullCredit(itemDoc, identifier);
  if (fullCredit !== null) {
    const mapped = mapResponseValue(itemDoc, identifier, variables);
    if (!Number.isNaN(mapped)) return evaluateMappedValue(mapped, fullCredit);
  }

  const correctValue = getCorrectResponse(itemDoc, identifier);
  if (correctValue === null) return null;

  return compareResponseValues(itemDoc, identifier, variables[identifier] ?? null, correctValue)
    ? 'correct'
    : 'incorrect';
}

/**
 * The mapped value that earns a mapped response full credit:
 *
 * 1. What its correct response maps to. For a response "measured against a
 *    more complex scale than correct/incorrect", the correct response
 *    "should be set to the (or an) optimal value" (QTI 3 Information Model,
 *    ResponseDeclaration correctResponse), so a response worth at least as
 *    much is a full-credit answer. The answer key grades a single value by
 *    the same rule (see gradeMapped in keyGrade.ts).
 * 2. Without a correct response, or one that maps to nothing or to a value that
 *    isn't finite, the most the mapping can award where that can be inferred
 *    (see inferResponseMaxScore).
 *
 * This is a reference, not a bound: another response may map higher.
 *
 * Identifier attributes are read as written; pass a document from
 * `parseQtiDocument` (as core's entry points do).
 *
 * @returns The full-credit value, or null when the response has no mapping
 *   (qti-mapping or qti-area-mapping) or neither of the above is above 0
 */
export function getResponseFullCredit(itemDoc: Document, identifier: string): number | null {
  if (!getResponseMapping(itemDoc, identifier) && !getAreaMapping(itemDoc, identifier)) return null;

  const correctValue = getCorrectResponse(itemDoc, identifier);
  if (correctValue !== null) {
    const correctMapped = finiteNumber(mapResponseValue(itemDoc, identifier, { [identifier]: correctValue }));
    if (correctMapped !== null && correctMapped > 0) return correctMapped;
  }

  const inferredMax = inferResponseMaxScore(itemDoc, identifier);
  return inferredMax !== null && inferredMax > 0 ? inferredMax : null;
}

/**
 * Map a response through whichever mapping its declaration has: its
 * qti-mapping (qti-map-response), else its qti-area-mapping
 * (qti-map-response-point)
 */
function mapResponseValue(itemDoc: Document, identifier: string, variables: Record<string, unknown>): number {
  return getResponseMapping(itemDoc, identifier)
    ? mapResponse(itemDoc, identifier, variables)
    : mapResponsePoint(itemDoc, identifier, variables);
}

/**
 * Turns a mapped value into a verdict relative to the full-credit value
 */
function evaluateMappedValue(value: number, fullCredit: number): ResponseEvaluation {
  if (value >= fullCredit) return 'correct';
  if (value <= 0) return 'incorrect';
  return 'partial';
}
