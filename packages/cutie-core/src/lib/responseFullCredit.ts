import { finiteNumber } from '../utils/typeParser.js';
import { inferResponseMaxScore } from './deriveMaxScore.js';
import {
  getAreaMapping,
  getCorrectResponse,
  getResponseMapping,
  mapResponse,
  mapResponsePoint,
} from './responseDeclarations.js';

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
 * This is a reference, not a bound: another response may map higher. The
 * editor checks a response against it for full credit.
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
