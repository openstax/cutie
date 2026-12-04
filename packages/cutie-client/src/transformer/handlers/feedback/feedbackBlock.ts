import { registry } from '../../registry.js';
import type { ElementHandler, TransformContext } from '../../types.js';
import { announceFeedback } from './feedbackAnnouncer.js';
import { createFeedbackIcon, FEEDBACK_ICON_STYLES, isFeedbackType } from './feedbackIcons.js';

/**
 * Handler for qti-feedback-block elements.
 * Renders block-level feedback content that appears as distinct sections.
 *
 * Server-side (cutie-core) has already handled visibility logic.
 * By the time XML reaches the client, only visible feedback elements remain.
 */
class FeedbackBlockHandler implements ElementHandler {
  canHandle(element: Element): boolean {
    return element.tagName.toLowerCase() === 'qti-feedback-block';
  }

  transform(element: Element, context: TransformContext): DocumentFragment {
    const fragment = document.createDocumentFragment();

    registerFeedbackBlockStyles(context);

    const div = document.createElement('div');
    div.className = 'cutie-feedback-block';

    const identifier = element.getAttribute('identifier');
    if (identifier) {
      div.dataset.identifier = identifier;
    }

    const outcomeIdentifier = element.getAttribute('outcome-identifier');
    if (outcomeIdentifier) {
      div.dataset.outcomeIdentifier = outcomeIdentifier;
    }

    const feedbackType = element.getAttribute('data-feedback-type');
    if (feedbackType) {
      div.dataset.feedbackType = feedbackType;
    }

    if (feedbackType && isFeedbackType(feedbackType)) {
      div.appendChild(createFeedbackIcon(feedbackType));
    }

    if (context.transformChildren) {
      div.appendChild(context.transformChildren(element));
    }

    announceFeedback(element, div, context);

    fragment.appendChild(div);
    return fragment;
  }
}

registry.register('feedback-block', new FeedbackBlockHandler(), 50);

/**
 * Register the feedback block and icon styles once
 */
export function registerFeedbackBlockStyles(context: TransformContext): void {
  if (context.styleManager && !context.styleManager.hasStyle('cutie-feedback-block')) {
    context.styleManager.addStyle('cutie-feedback-block', FEEDBACK_BLOCK_STYLES);
  }
  if (context.styleManager && !context.styleManager.hasStyle('cutie-feedback-icon')) {
    context.styleManager.addStyle('cutie-feedback-icon', FEEDBACK_ICON_STYLES);
  }
}

/*
 * One family for every typed feedback block (the system's item verdict, and
 * authored blocks with data-feedback-type): a lightly tinted panel with an
 * icon. The type shows in the icon (shape and color) and the tint, which is
 * mixed from the type's color and the background, so every theme gets it with
 * no color of its own. Nothing depends on the tint: forced colors drop it and
 * draw the border instead. Body text is upright: italics are hard to read in
 * long explanations.
 */
const FEEDBACK_BLOCK_STYLES = `
  .cutie-feedback-block[data-feedback-type="correct"],
  .cutie-feedback-block[data-feedback-type="incorrect"],
  .cutie-feedback-block[data-feedback-type="info"] {
    --cutie-feedback-accent: var(--cutie-feedback-info);
    --cutie-feedback-block-padding-y: 0.75em;
    display: block;
    position: relative;
    margin: 0.75em 0;
    padding: var(--cutie-feedback-block-padding-y) 1em var(--cutie-feedback-block-padding-y) 2.5em;
    border: 1px solid color-mix(in srgb, var(--cutie-feedback-accent) 50%, var(--cutie-bg));
    border-radius: 6px;
    background-color: color-mix(in srgb, var(--cutie-feedback-accent) 12%, var(--cutie-bg));
    color: var(--cutie-text);
  }

  .cutie-feedback-block[data-feedback-type="correct"] {
    --cutie-feedback-accent: var(--cutie-feedback-correct);
  }

  .cutie-feedback-block[data-feedback-type="incorrect"] {
    --cutie-feedback-accent: var(--cutie-feedback-incorrect);
  }

  /* align icon to the first line of text */
  .cutie-feedback-block .cutie-feedback-icon {
    position: absolute;
    left: 1em;
    top: var(--cutie-feedback-block-padding-y);
    height: calc(1em * var(--cutie-line-height, 1.5));
  }

  .cutie-feedback-block .cutie-feedback-icon__svg {
    transform: none;
    width: 1.125em;
    height: 1.125em;
  }

  .cutie-feedback-block > .cutie-feedback-icon + * {
    margin-top: 0;
  }

  .cutie-feedback-block > :last-child {
    margin-bottom: 0;
  }

  /* The item verdict: one line, the verdict word first */
  .cutie-item-verdict .cutie-item-verdict__label {
    font-weight: 700;
  }
`;
