import { announce } from '../../../utils/liveRegion.js';
import type { TransformContext } from '../../types.js';
import { registerFeedbackBlockStyles } from '../feedback/feedbackBlock.js';
import { createFeedbackIcon } from '../feedback/feedbackIcons.js';

const VERDICTS = ['correct', 'incorrect', 'partial'] as const;

export type Verdict = (typeof VERDICTS)[number];

const VERDICT_TEXT: Record<Verdict, string> = {
  correct: 'Correct',
  incorrect: 'Incorrect',
  partial: 'Partially correct',
};

/** Announced with the verdict once the correct answers are marked */
export const ANSWERS_SHOWN_TEXT = 'Correct answers are marked in the question.';

/** Announced with the verdict once finished, when feedback shows but correct answers don't */
export const FEEDBACK_SHOWN_TEXT = 'Feedback is shown in the question.';

/**
 * Whether core sent the correct response (the item shows correct answers).
 */
function showsCorrectResponse(itemBody: Element): boolean {
  return itemBody.ownerDocument.getElementsByTagName('qti-correct-response').length > 0;
}

/**
 * Whether the item shows any feedback (core leaves only the visible feedback
 * in the template).
 */
function showsFeedback(itemBody: Element): boolean {
  const doc = itemBody.ownerDocument;
  return ['qti-feedback-block', 'qti-feedback-inline', 'qti-modal-feedback']
    .some((tag) => doc.getElementsByTagName(tag).length > 0);
}

/**
 * Read the verdict core placed on the item body.
 * Returns null when absent (the response couldn't be judged) or unrecognized.
 */
export function getVerdict(itemBody: Element): Verdict | null {
  const value = itemBody.getAttribute('data-cutie-evaluation');
  return VERDICTS.includes(value as Verdict) ? (value as Verdict) : null;
}

/**
 * Create the block stating the verdict core placed on the item body, or null
 * when there is none: a feedback block with the verdict's icon, the verdict
 * in words, and after it the retry message core sent with it, if any (on a
 * fresh try, see the maxTries and retryMessage delivery options). Partial
 * uses the info color with its own half-filled icon, distinct from correct
 * and incorrect.
 *
 * The verdict is always visible text, never the icon alone: a retry message
 * is the host's text and needn't name the verdict. The icon is decorative.
 *
 * The verdict is new whenever it is sent, so it is announced on any render
 * after the first (a render that resumes the attempt shows it without
 * announcing it): with the retry message on a fresh try; once finished, as a
 * sentence, followed by a pointer to the marked correct answers, or else to
 * the feedback, when the question shows them. It reports whether it
 * announced a finishing verdict, so the caller can leave that render's
 * authored feedback unannounced (see beginFeedbackRender).
 */
export function createItemVerdict(itemBody: Element, context: TransformContext): ItemVerdict | null {
  const verdict = getVerdict(itemBody);
  if (!verdict) return null;

  // An empty retry message would leave the verdict to the icon alone
  const retryMessage = itemBody.getAttribute('data-cutie-retry-message') || null;
  const verdictText = VERDICT_TEXT[verdict];
  registerFeedbackBlockStyles(context);

  const block = document.createElement('div');
  block.className = 'cutie-feedback-block cutie-item-verdict';
  block.dataset.feedbackType = verdict === 'partial' ? 'info' : verdict;
  block.appendChild(createFeedbackIcon(verdict, { decorative: true }));

  const message = document.createElement('p');
  const label = document.createElement('span');
  label.className = 'cutie-item-verdict__label';
  label.textContent = retryMessage === null ? verdictText : `${verdictText}.`;
  message.appendChild(label);
  if (retryMessage !== null) message.append(' ', retryMessage);
  block.appendChild(message);

  if (context.state?.get('isUpdate') === true) {
    if (retryMessage !== null) {
      announce(context, `${verdictText}: ${retryMessage}`);
    } else {
      // Once finished, the announcement points to what the question now
      // shows, and the authored feedback isn't read out too: it stays in the
      // question, to be read in place
      const pointer = showsCorrectResponse(itemBody)
        ? ` ${ANSWERS_SHOWN_TEXT}`
        : showsFeedback(itemBody) ? ` ${FEEDBACK_SHOWN_TEXT}` : '';
      announce(context, `${verdictText}.${pointer}`);
      return { element: block, announcedFinish: true };
    }
  }

  return { element: block, announcedFinish: false };
}

export interface ItemVerdict {
  element: HTMLDivElement;
  /** The verdict of a finished attempt was announced, pointing to the question */
  announcedFinish: boolean;
}
