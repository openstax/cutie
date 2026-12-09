import type { ConstraintViolation } from '../interactionHelpers/constraints.js';
import type { Credits } from '../interactionHelpers/keyAnswers.js';
import type { ShuffleGroup } from '../interactionHelpers/shuffleGroups.js';

/**
 * What core needs to know about one kind of interaction. Every hook is
 * optional: an interaction without one takes no part in what the hook is
 * for.
 */
export interface InteractionHooks {
  /**
   * The options it offers a learner guessing through tries: each one a
   * learner can pick (a choice) or make (a pairing). Null when its options
   * can't be counted, so retrying it can't be bounded (see
   * deriveSmartMaxTries). Without the hook, they can't be counted.
   */
  guessableOptions?(interaction: Element, itemDoc: Document): number | null;

  /** The constraints a submitted response breaks (see validateSubmission) */
  validate?(interaction: Element, response: unknown): ConstraintViolation[];

  /** The groups of choices it shuffles (see initializeState and renderTemplate) */
  shuffleGroups?(interaction: Element): ShuffleGroup[];

  /**
   * Its max-choices, with its default when not given, for bounding a
   * mapped score (see inferResponseMaxScore)
   */
  maxChoices?(interaction: Element): number;

  /** The identifiers a learner selects from, for bounding a mapped score (see inferResponseMaxScore) */
  selectable?(interaction: Element): string[];

  /** The elements holding a value, for its key match stamp (see markKeyMatches) */
  keyHolders?(interaction: Element, value: string): KeyHolding;

  /** Whether its directedPair values are judged at their target (see markKeyMatches) */
  keyedByTarget?: boolean;

  /**
   * The values to show at each of its holders where the learner's credited
   * values leave something out: every holder, with none where nothing is
   * missing (see markKeyAnswers)
   */
  keyAnswers?(interaction: Element, correct: string[], response: string[], credits: Credits): Map<Element, string[]>;
}

/**
 * The elements holding a value, and what a holder's stamp lists for it:
 * undefined when the holder holds that one value alone
 */
export interface KeyHolding {
  holders: Element[];
  listing?: string;
}
