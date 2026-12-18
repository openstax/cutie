import type { Score } from '../types.js';
import { requireFinite } from '../utils/typeParser.js';
import { deriveMaxScore } from './deriveMaxScore.js';

/**
 * Round a score to 12 significant digits to remove floating point noise (0.1 +
 * 0.2 is 0.3, not 0.30000000000000004), so scores compare and print as
 * authored. Significant digits keep small scores, which a fixed number of
 * decimal places would round away.
 */
export function roundScore(score: number): number {
  return Number(score.toPrecision(12));
}

/**
 * Whether a maximum score can judge a try: a try has no verdict without a
 * maximum above 0 (see evaluateTry).
 */
export function hasVerdictMaximum(max: number | null): boolean {
  return max !== null && max > 0;
}

/**
 * Builds an xAPI-compatible Score object from raw score and max score values.
 * Raw, max and scaled are rounded (see roundScore), so a full score scales to exactly 1.
 *
 * @param raw - The raw score achieved, finite
 * @param max - The maximum possible score, finite
 * @returns A Score object with raw, min, max, and scaled values
 * @throws When the scaled score isn't a finite number
 */
export function buildScore(raw: number, max: number): Score {
  const rawScore = roundScore(raw);
  const maxScore = roundScore(max);
  const scaled = requireFinite(maxScore > 0 ? roundScore(rawScore / maxScore) : 0, 'The scaled score');
  return { raw: rawScore, min: 0, max: maxScore, scaled };
}

/**
 * The Score for a raw score and the item's maximum, which may not be known:
 * with no maximum there is no scaled score to give, so null.
 *
 * @throws When the raw score or the scaled score isn't a finite number
 */
export function scoreFor(raw: number, max: number | null): Score | null {
  requireFinite(raw, 'SCORE');
  return max === null ? null : buildScore(raw, max);
}

/**
 * Extract standard outcome variables (SCORE, MAXSCORE) from variables object
 * and build an xAPI-compatible Score.
 *
 * Returns null when the item sets no score or its maximum isn't known (see
 * deriveMaxScore).
 *
 * @param variables - The current variable state
 * @param itemDoc - The QTI assessment item document
 * @returns A Score object or null if score cannot be determined
 * @throws When the score, a declared maximum or the scaled score isn't a finite number, whether or not the others are known
 */
export function extractStandardOutcomes(
  variables: Record<string, unknown>,
  itemDoc: Document
): Score | null {
  // Extract SCORE
  const scoreValue = variables['SCORE'];
  const rawScore = typeof scoreValue === 'number' ? scoreValue : null;

  // Read first, so an item with no SCORE still has its maximum checked
  const maxScore = deriveMaxScore(itemDoc, variables);

  return rawScore === null ? null : scoreFor(rawScore, maxScore);
}
