/**
 * Shared helpers for drawing the evaluation cutie-core adds to the template:
 * the verdict on the item as a whole (itemVerdict), and each interaction's
 * correct response (correctAnswerDisplay).
 */
export {
  type AnswerFacts,
  type AnswerMark,
  answerMarkId,
  answerMarkOf,
  cloneLabel,
  combineInText,
  creditsIdentifier,
  CORRECT_ANSWER_TEXT,
  createCorrectAnswerSummary,
  type CorrectAnswerSummaryOptions,
  type InlineAnswerOptions,
  isCredited,
  keyAnswerOf,
  markAnswer,
  type MarkAnswerOptions,
  markInlineAnswer,
  optionAnswerFacts,
  type MarkPlacement,
  parseDirectedPair,
  placeInText,
  readCorrectResponse,
  registerCorrectAnswerStyles,
} from './correctAnswerDisplay.js';
export { createItemVerdict, getVerdict, type ItemVerdict, type Verdict } from './itemVerdict.js';
