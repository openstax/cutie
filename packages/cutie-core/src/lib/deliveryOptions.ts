import { DeliveryOptions } from '../types.js';
import type { RuntimeState } from './runtimeState.js';

const DEFAULT_DELIVERY_OPTIONS: Required<DeliveryOptions> = {
  showFeedback: true,
  showEvaluation: 'none',
  shuffleOverride: 'none',
  maxTries: 1,
  retryMessage: 'That wasn\'t quite right. Tries remaining: {n}',
};

/**
 * Fills in defaults for any delivery option not given.
 */
export function resolveDeliveryOptions(options?: DeliveryOptions): Required<DeliveryOptions> {
  return {
    showFeedback: options?.showFeedback ?? DEFAULT_DELIVERY_OPTIONS.showFeedback,
    showEvaluation: options?.showEvaluation ?? DEFAULT_DELIVERY_OPTIONS.showEvaluation,
    shuffleOverride: options?.shuffleOverride ?? DEFAULT_DELIVERY_OPTIONS.shuffleOverride,
    maxTries: options?.maxTries ?? DEFAULT_DELIVERY_OPTIONS.maxTries,
    retryMessage: options?.retryMessage ?? DEFAULT_DELIVERY_OPTIONS.retryMessage,
  };
}

/**
 * Whether the attempt is terminal: completed, with no further submissions.
 * Feedback that appears from here on is subject to `showFeedback`.
 */
export function isTerminal(state: RuntimeState): boolean {
  return state.completionStatus === 'completed';
}

/**
 * Whether the attempt's responses may be evaluated for the learner: terminal,
 * with no manual scoring pending. Governs `showEvaluation`.
 */
export function canEvaluate(state: RuntimeState): boolean {
  return isTerminal(state) && !state.pendingManualScoring;
}
