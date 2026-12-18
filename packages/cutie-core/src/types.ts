/**
 * xAPI-compatible score representation.
 *
 * See: https://github.com/adlnet/xAPI-Spec/blob/master/xAPI-Data.md#2451-score
 */
export interface Score {
  /**
   * The score achieved in the experience. In a range of [min, max].
   */
  raw: number;

  /**
   * The lowest possible score. Always 0 for QTI items.
   */
  min: number;

  /**
   * The highest possible score: the item's MAXSCORE, else its SCORE's
   * `normal-maximum`, else what its standard response processing template can
   * score.
   */
  max: number;

  /**
   * The score related to the experience as modified by scaling.
   * Calculated as raw / max, or 0 if max is 0.
   */
  scaled: number;
}

/** A number that JSON has no form for, written as its XSD text */
export type NonFinite = 'INF' | '-INF' | 'NaN';

/**
 * How a value of each QTI base type is written in a TypedValue. A duration
 * is ISO 8601 text without years, months or weeks, such as `PT90.5S`, unless it isn't
 * finite. File values aren't supported.
 *
 * An integer or float is a JSON number or its text in XSD lexical form, such as
 * `"2.50"`: the text a learner entered, which core checks a `pattern-mask` against.
 * Text is the only way to write INF, -INF and NaN.
 */
export interface BaseTypeValues {
  boolean: boolean;
  integer: number | string;
  float: number | string;
  duration: string;
  string: string;
  identifier: string;
  uri: string;
  point: [number, number];
  pair: [string, string];
  directedPair: [string, string];
}

/** A single value under its base type, such as `{ "float": 2.5 }`; null is NULL */
export type TypedSingle = { [Type in keyof BaseTypeValues]: { [Key in Type]: BaseTypeValues[Type] } }[keyof BaseTypeValues] | null;

/** A container's values under their base type, such as `{ "identifier": ["A", "B"] }`; null is NULL */
export type TypedList = { [Type in keyof BaseTypeValues]: { [Key in Type]: BaseTypeValues[Type][] } }[keyof BaseTypeValues] | null;

/** One field of a record */
export interface TypedField {
  name: string;
  base: TypedSingle;
}

/**
 * The value of a QTI variable with its type, as plain JSON data: `base` for
 * single cardinality, `list` for multiple and ordered, `record` for record.
 *
 * The format is that of QTI 3 Implementation Guide Appendix C, "JSON Binding
 * for QTI variables in PCI", with a form added for non-finite numbers, which it
 * has none for.
 */
export type TypedValue =
  | { base: TypedSingle }
  | { list: TypedList }
  | { record: TypedField[] | null };

/**
 * Represents the state of a learner's attempt at a QTI assessment item: all the
 * information needed to resume, score, or display an item at a particular point
 * in time.
 *
 * It is a plain object holding only JSON data, so a host can store it as it is
 * or as JSON, and pass back what it read.
 */
export interface AttemptState {
  /**
   * Opaque variable storage managed by QTI template and response processing.
   * Contains response variables, outcome variables, template variables, and
   * any other item-defined variables.
   *
   * The host application should not interpret these values directly - they are
   * managed entirely by the QTI processing functions. A variable that has no
   * value yet is absent, which for a response differs from NULL: it still shows
   * its declared default.
   */
  variables: Record<string, TypedValue>;

  /**
   * Standard QTI outcome variable indicating whether the item attempt is complete.
   *
   * Values:
   * - "not_attempted": No response has been submitted yet
   * - "incomplete": Responses submitted but item allows further attempts (an
   *   adaptive item that isn't complete, or a fresh try)
   * - "completed": Item attempt is finished, no further submissions allowed,
   *   except resubmitting a response that awaits manual scoring
   *   (`pendingManualScoring`)
   * - "unknown": Completion status cannot be determined
   *
   * This is the primary field the host application uses to determine if
   * the item session should be ended.
   */
  completionStatus: 'not_attempted' | 'incomplete' | 'completed' | 'unknown';

  /**
   * xAPI-compatible score for this attempt.
   * Null when the item has no scaled score to give, because it sets no score
   * or its maximum isn't known (see `Score.max`). That is valid, not an error:
   * whether a person needs to score the item is signalled by
   * `pendingManualScoring` alone.
   * Always finite when set: a score, maximum or scaled score that isn't makes
   * the operation throw.
   * While `pendingManualScoring` is set it reflects the outcomes before
   * external scoring (a numeric outcome with no default starts at 0) and
   * isn't final.
   */
  score: Score | null;

  /**
   * Shuffle orders for interactions that are shuffled (see `DeliveryOptions.shuffleOverride`).
   * Maps response identifiers to ordered arrays of choice identifiers.
   * Generated during initializeState and applied during renderTemplate.
   *
   * For match interactions with two sets, uses keys like "RESPONSE_0" and "RESPONSE_1"
   * to store each set's shuffle order separately.
   */
  shuffleOrders?: Record<string, string[]>;

  /**
   * Correct responses set by template processing (qti-set-correct-response),
   * by response identifier. They take the place of the declared
   * qti-correct-response, making this attempt a clone of the item template.
   */
  correctResponses?: Record<string, TypedValue>;

  /**
   * Default values set by template processing (qti-set-default-value), by
   * variable identifier. They take the place of the declared
   * qti-default-value, including when a fresh try resets outcomes.
   */
  defaultValues?: Record<string, TypedValue>;

  /**
   * Comments from external scoring (e.g., AI-generated feedback for human-scored items).
   * Null when no external scoring has been performed.
   */
  comments?: string | null;

  /**
   * Present when the item needs external scoring (e.g., human or AI grading):
   * its SCORE is `external-scored="human"`. Contains metadata for the scorer to
   * use, the item's maximum score, or null when it isn't known. Cleared by
   * `setScore()`; `score` isn't final until then.
   */
  pendingManualScoring?: { maxScore: number | null };

  /**
   * The delivery options this attempt began under, defaults filled in.
   * Fixed for the life of the attempt; every later operation follows them.
   */
  options: Required<DeliveryOptions>;

  /**
   * Feedback withheld from the learner under `showFeedback: false`.
   * Decided on the turn the attempt becomes terminal and applied as-is on every
   * later render, so resuming the attempt reproduces the same template.
   */
  withheldFeedback?: FeedbackIdentity[];

  /**
   * Tries the learner gets in all: `DeliveryOptions.maxTries` resolved at
   * `beginAttempt`, with `'smart'` replaced by the number it derives.
   * Fixed for the life of the attempt.
   */
  triesAllowed: number;

  /**
   * Tries the learner has ended, counted on every submission that reports
   * `tryConsumed`. The try in progress is `triesUsed + 1`; once the attempt is
   * terminal, `triesUsed` is the try it ended on.
   */
  triesUsed: number;

  /**
   * Tries the learner has left under `DeliveryOptions.maxTries`, counting the
   * one in progress. A try ends when response processing completes the item.
   * When a try ends short of fully correct with tries left, the attempt
   * continues with a fresh try (see `retryVerdict`); otherwise it is terminal,
   * and no tries remain.
   */
  triesRemaining: number;

  /**
   * How the learner's last try was judged, when it fell short and the attempt
   * continued with a fresh try. Present from the submission that ended that try
   * until the fresh try ends, and drawn on the template until the fresh try's
   * first submission. Meanwhile `score` stays the last try's.
   */
  retryVerdict?: 'incorrect' | 'partial';
}

/**
 * Identifies a feedback element by its tag, outcome-identifier and identifier.
 */
export interface FeedbackIdentity {
  tagName: string;
  outcomeIdentifier: string;
  identifier: string;
}

/**
 * Options that govern how an attempt is delivered to the learner.
 *
 * Chosen when an attempt begins and fixed for its life. The defaults follow QTI:
 * feedback as the item's rules decide, no evaluation of the response beyond what
 * the item renders, and choices shuffled only where the item says `shuffle="true"`.
 * None of the options changes scoring.
 */
export interface DeliveryOptions {
  /**
   * Show feedback that appears when the attempt becomes terminal.
   * Feedback shown on earlier turns is unaffected. Defaults to `true`.
   */
  showFeedback?: boolean;

  /**
   * What the learner is told about how their response was judged, once the
   * attempt is terminal. Each level includes the one before it:
   * - `'none'`: nothing beyond what the item renders
   * - `'correctness'`: the item as a whole is marked correct, incorrect or partial
   * - `'correctResponse'`: the verdict, plus each interaction's correct response
   *
   * Defaults to `'none'`.
   */
  showEvaluation?: 'none' | 'correctness' | 'correctResponse';

  /**
   * Overrides the item's `shuffle` attributes:
   * - `'none'`: follow them, as QTI does
   * - `'shuffle'`: shuffle every interaction that supports shuffling unless it says `shuffle="false"`
   * - `'never'`: never shuffle
   *
   * Choices marked `fixed` keep their position under every value. Defaults to `'none'`.
   */
  shuffleOverride?: 'none' | 'shuffle' | 'never';

  /**
   * How many tries the learner gets. A try ends when response processing
   * completes the item: every submission for a non-adaptive item, or the
   * submission an adaptive item completes itself on.
   *
   * A try that ends short of fully correct, with tries left, starts a fresh try:
   * the item's outcomes are reset, and its feedback waits for the attempt to be
   * terminal. The `retryMessage` leads the item, with the last try's verdict
   * for the item as a whole. A non-adaptive item keeps the learner's responses;
   * an adaptive item starts over.
   *
   * The attempt is terminal once a try is fully correct, the tries run out, a
   * try awaits manual scoring, or a try has no verdict because the item has no
   * score or no maximum above 0. `'smart'` derives the number from the item's
   * interactions, and gives 1 to an item with no maximum above 0 when the
   * attempt begins. Defaults to `1`.
   */
  maxTries?: number | 'smart';

  /**
   * Shown at the top of an item when it starts a fresh try, with `{n}`
   * replaced by the tries remaining. Defaults to
   * `"That wasn't quite right. Tries remaining: {n}"`.
   */
  retryMessage?: string;
}

/**
 * Options for previewing an item (see `renderPreview`).
 */
export interface PreviewOptions {
  /**
   * Show only the feedback the item shows as an attempt begins, rather than
   * all of it; correct responses are shown either way. An adaptive item is
   * always previewed compact: its feedback belongs to the stages of an
   * attempt, which a preview has not run. Defaults to `false`.
   */
  compact?: boolean;
}

/**
 * Response data submitted by the learner.
 * Maps response identifiers to their values, each with the cardinality and base
 * type its response declaration gives.
 */
export type ResponseData = Record<string, TypedValue>;

/**
 * An asset URL to resolve, as authored, with the document it appears in.
 */
export interface AssetRequest {
  /** The URL, unresolved, as authored: relative URLs are relative to its document */
  url: string;
  /**
   * The href of the document the URL appears in, as the rendered document
   * references it (e.g. a docked stimulus's `href`). Missing when the URL
   * appears in the rendered document itself.
   */
  base?: string;
}

/**
 * Async callback to resolve asset URLs.
 * Receives an array of asset requests and returns resolved URLs in the same order.
 */
export type AssetResolver = (assets: AssetRequest[]) => Promise<string[]>;

/**
 * An item's reference to a shared stimulus (`qti-assessment-stimulus-ref`).
 */
export interface StimulusReference {
  /** The identifier the item knows the stimulus by */
  identifier: string;
  /** The URI of the stimulus, relative to the item, as authored */
  href: string;
  /** The stimulus title, when the reference has one */
  title?: string;
}

/**
 * A stimulus an item depends on (see `listItemDependencies`).
 */
export interface StimulusDependency extends StimulusReference {
  /**
   * Whether the item body places the stimulus itself, with an element whose
   * `data-stimulus-idref` names it. A docked stimulus is inlined into the item's
   * templates (see `ProcessingOptions.resolveStimuli`); the delivery system
   * places one that is not.
   */
  docked: boolean;
}

/**
 * Everything external an item definition references, for a host to resolve.
 */
export interface ItemDependencies {
  /** Unique asset URLs, unresolved, in document order */
  assets: string[];
  /** The stimuli the item references, in document order */
  stimuli: StimulusDependency[];
}

/**
 * Everything external a stimulus definition references, for a host to resolve.
 */
export interface StimulusDependencies {
  /** Unique asset URLs, unresolved, relative to the stimulus, in document order */
  assets: string[];
}

/**
 * Async callback to resolve shared stimuli.
 * Receives stimulus references and returns the `qti-assessment-stimulus` XML of each,
 * in the same order.
 */
export type StimulusResolver = (refs: StimulusReference[]) => Promise<string[]>;

/**
 * Options for template processing operations.
 */
export interface ProcessingOptions {
  /**
   * Optional async callback to resolve asset URLs before returning sanitized XML.
   * When provided, all `src` and `data` attributes are collected and passed to this
   * resolver in batch, including those of docked stimuli, each with the document
   * it appears in (see `AssetRequest`). The resolved URLs replace the original
   * attribute values.
   */
  resolveAssets?: AssetResolver;

  /**
   * Async callback to resolve the stimuli an item docks in its body (see
   * `StimulusDependency.docked`). Required to render an item that docks one.
   * The docked stimuli are passed to this resolver in batch, and the body of
   * each is inlined into its dock, before assets are resolved (its assets
   * with the stimulus's `href` as their `base`). Stimuli the item
   * references without docking are left to the delivery system, and never
   * passed here.
   */
  resolveStimuli?: StimulusResolver;
}
