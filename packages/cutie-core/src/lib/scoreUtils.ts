import type { Score } from '../types.js';
import { formatFloatLexical } from '../utils/typeParser.js';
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

/** The score, or throws when it isn't a finite number, which JSON can't hold and no scaled score can come from */
export function requireFiniteScore(score: number): number {
  if (!Number.isFinite(score)) throw new Error(`Score must be a finite number, got ${formatFloatLexical(score)}`);
  return score;
}

/**
 * Builds an xAPI-compatible Score object from raw score and max score values.
 * Raw, max and scaled are rounded (see roundScore), so a full score scales to exactly 1.
 *
 * @param raw - The raw score achieved
 * @param max - The maximum possible score, finite (see deriveMaxScore)
 * @returns A Score object with raw, min, max, and scaled values
 * @throws When the raw score or the scaled score isn't a finite number
 */
export function buildScore(raw: number, max: number): Score {
  const rawScore = roundScore(requireFiniteScore(raw));
  const maxScore = roundScore(max);
  const scaled = maxScore > 0 ? roundScore(rawScore / maxScore) : 0;
  if (!Number.isFinite(scaled)) throw new Error(`The scaled score must be a finite number, got ${formatFloatLexical(scaled)}`);
  return { raw: rawScore, min: 0, max: maxScore, scaled };
}

/**
 * Extract standard outcome variables (SCORE, MAXSCORE) from variables object
 * and build an xAPI-compatible Score.
 *
 * Returns null if either raw score or max score cannot be determined: the item
 * sets no score, or its maximum isn't known.
 *
 * @param variables - The current variable state
 * @param itemDoc - The QTI assessment item document
 * @returns A Score object or null if score cannot be determined
 * @throws When the score, the maximum or the scaled score isn't a finite number
 */
export function extractStandardOutcomes(
  variables: Record<string, unknown>,
  itemDoc: Document
): Score | null {
  // Extract SCORE
  const scoreValue = variables['SCORE'];
  const rawScore = typeof scoreValue === 'number' ? scoreValue : null;

  // Derive MAXSCORE using shared function, which checks it before an item with
  // no SCORE skips the rest
  const maxScore = deriveMaxScore(itemDoc, variables);

  // Return null if either value cannot be determined
  if (rawScore === null || maxScore === null) {
    return null;
  }

  return buildScore(rawScore, maxScore);
}
