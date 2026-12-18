import { isAdaptive } from './adaptive.js';
import { resetOutcomeVariables } from './initializeState.js';
import type { RuntimeState } from './runtimeState.js';

/**
 * The state a submission leaves the attempt in, and whether it ended a try.
 */
export interface TryOutcome {
  state: RuntimeState;
  tryConsumed: boolean;
}

/**
 * Counts the try a processed submission ended, if any, and continues the
 * attempt with a fresh try when that try fell short and tries remain.
 *
 * A try ends when response processing completes the item. Resubmitting while
 * a try awaits manual scoring edits that try rather than ending another.
 * Once the attempt is terminal, no tries remain. Within a fresh try, the last
 * try's verdict and score stand until the try ends.
 *
 * @param itemDoc - Parsed QTI assessment item XML document
 * @param priorState - The state the submission was made to
 * @param processedState - The state response processing produced
 */
export function endTry(itemDoc: Document, priorState: RuntimeState, processedState: RuntimeState): TryOutcome {
  if (processedState.completionStatus !== 'completed' || priorState.pendingManualScoring) {
    return { state: continueTry(priorState, processedState), tryConsumed: false };
  }

  const triesUsed = priorState.triesUsed + 1;
  const terminal: TryOutcome = {
    state: { ...processedState, triesUsed, triesRemaining: 0 },
    tryConsumed: true,
  };

  const triesRemaining = priorState.triesRemaining - 1;
  if (triesRemaining <= 0 || processedState.pendingManualScoring) return terminal;

  const verdict = evaluateTry(processedState);
  if (verdict !== 'incorrect' && verdict !== 'partial') return terminal;

  return {
    state: beginNextTry(itemDoc, { ...processedState, triesUsed, triesRemaining }, verdict),
    tryConsumed: true,
  };
}

/**
 * A submission that doesn't end a try. Within a fresh try, the last try's
 * verdict and score stand: the score response processing produced belongs to
 * a try still in progress.
 */
function continueTry(priorState: RuntimeState, processedState: RuntimeState): RuntimeState {
  if (!priorState.retryVerdict) return processedState;
  return { ...processedState, score: priorState.score, retryVerdict: priorState.retryVerdict };
}

/**
 * A verdict on the item as a whole (see evaluateTry)
 */
export type ResponseEvaluation = 'correct' | 'incorrect' | 'partial';

/**
 * Whether a maximum score can judge a try: a try has no verdict without a
 * maximum above 0 (see evaluateTry).
 */
export function hasVerdictMaximum(max: number | null): max is number {
  return max !== null && max > 0;
}

/**
 * Judges a finished try as a whole, by its score: correct at the maximum,
 * incorrect at 0 or below, partial between. Null when there is no score to
 * judge by: the item sets no score, its maximum isn't known, or the maximum
 * isn't above 0. Responses aren't judged on their own here: response processing can
 * combine them.
 */
export function evaluateTry(state: RuntimeState): ResponseEvaluation | null {
  if (!state.score) return null;
  const { raw, max } = state.score;
  if (!hasVerdictMaximum(max)) return null;
  if (raw >= max) return 'correct';
  return raw <= 0 ? 'incorrect' : 'partial';
}

/**
 * Starts a fresh try after one that fell short.
 *
 * Template variables, template processing's results, shuffle orders and
 * delivery options carry over, so the learner sees the same variant.
 * Outcomes and numAttempts start over, so no
 * feedback from the last try shows. A non-adaptive item keeps the learner's
 * responses; an adaptive item, whose responses belong to steps it has moved
 * past, starts over entirely. The score stays the last try's until the next
 * try ends.
 */
function beginNextTry(
  itemDoc: Document,
  ended: RuntimeState,
  verdict: 'incorrect' | 'partial'
): RuntimeState {
  const variables = { ...ended.variables };

  resetOutcomeVariables(itemDoc, variables, ended.defaultValues);
  delete variables.completionStatus;
  variables.numAttempts = 0;

  // An adaptive item's responses start over as they began: without a value,
  // or with the default template processing set
  if (isAdaptive(itemDoc)) {
    for (const identifier of responseIdentifiers(itemDoc)) {
      delete variables[identifier];
      if (ended.defaultValues && identifier in ended.defaultValues) {
        variables[identifier] = ended.defaultValues[identifier];
      }
    }
  }

  return {
    variables,
    completionStatus: 'incomplete',
    score: ended.score,
    options: ended.options,
    ...(ended.shuffleOrders && { shuffleOrders: ended.shuffleOrders }),
    ...(ended.correctResponses && { correctResponses: ended.correctResponses }),
    ...(ended.defaultValues && { defaultValues: ended.defaultValues }),
    triesAllowed: ended.triesAllowed,
    triesUsed: ended.triesUsed,
    triesRemaining: ended.triesRemaining,
    retryVerdict: verdict,
  };
}

function responseIdentifiers(itemDoc: Document): string[] {
  return Array.from(itemDoc.getElementsByTagName('qti-response-declaration'))
    .map((declaration) => declaration.getAttribute('identifier'))
    .filter((identifier): identifier is string => !!identifier);
}
