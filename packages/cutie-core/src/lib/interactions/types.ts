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
   * How template processing hides its elements, by tag name, where hiding
   * isn't removing the element with its content (see
   * processTemplateConditionals). Only one interaction may handle a tag.
   * A handler applies to every element of its tag, wherever it appears, not
   * only inside the registering interaction. Several tags are shared
   * (qti-simple-choice in choice and order, qti-simple-associable-choice in
   * match and associate, qti-gap-text in gap match and graphic gap match), so
   * a module should only register a tag whose rule the spec states for that
   * tag.
   */
  templateHide?: Readonly<Record<string, TemplateHide>>;

  /**
   * The options it offers a learner guessing through tries: each one a
   * learner can pick (a choice) or make (a pairing). Null when its options
   * can't be counted, so retrying it can't be bounded (see
   * deriveSmartMaxTries). Without the hook, they can't be counted.
   */
  guessableOptions?(interaction: Element, itemDoc: Document): number | null;

  /**
   * The constraints a submitted response breaks (see readSubmission). The
   * response has its declared type, or is NULL. `texts` holds the text of each of
   * its values: for a number, the text it was submitted as, which a plain
   * number has lost (see submittedNumberTexts).
   */
  validate?(interaction: Element, response: unknown, texts: string[]): ConstraintViolation[];

  /** The groups of choices it shuffles (see initializeState and renderTemplate) */
  shuffleGroups?(interaction: Element): ShuffleGroup[];

  /**
   * Its max-choices, with its default when not given, for bounding a
   * mapped score (see inferResponseMaxScore)
   */
  maxChoices?(interaction: Element): number;

  /** The identifiers a learner selects from, for bounding a mapped score (see inferResponseMaxScore) */
  selectable?(interaction: Element): string[];

  /** The elements holding a value, for its key grade stamp (see markKeyGrades) */
  keyHolders?(interaction: Element, value: string): KeyHolding;

  /**
   * Every value a learner could give in the place a value takes, for the
   * range the mapping allows there (see keyGrades): each of its options, or
   * each of its choices placed at the value's target. Null when any value
   * could be given (a typed entry).
   */
  alternatives?(interaction: Element, value: string): string[] | null;

  /**
   * The values to show at each of its holders where the learner's credited
   * values leave something out: every holder, with none where nothing is
   * missing (see markKeyAnswers). `response` holds each value once: a
   * repeated value earns no more credit (QTI 3 Information Model §2.11.1.5).
   */
  keyAnswers?(interaction: Element, correct: string[], response: string[], credits: Credits): Map<Element, string[]>;
}

/**
 * Hides an element for template processing: takes it out of the copy of the
 * item the learner is shown, leaving whatever of it they are still presented.
 * Elements are hidden in document order, so its descendants are processed
 * after it, wherever it leaves them.
 */
export type TemplateHide = (element: Element) => void;

/**
 * The elements holding a value, and what a holder's stamp lists for it:
 * undefined when the holder holds that one value alone
 */
export interface KeyHolding {
  holders: Element[];
  listing?: string;
}
