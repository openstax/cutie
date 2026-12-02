import { CONTENT_CONTAINER } from '../../../styles/breakpoints.js';

/** Space below which per-group word banks stack instead of sitting side by side */
const BANKS_MIN_WIDTH = '37.5rem';

export const GAP_STYLES = `
  /*
   * Gaps are sized to the widest choice they accept (--cutie-gap-fill-width,
   * set by the controller), so filling one never reflows the text. The gap
   * sits on the text baseline. Its correct answer, once shown, follows it
   * (see markInlineAnswer), so nothing is reserved before then.
   */
  .cutie-gap {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: max(4em, var(--cutie-gap-fill-width, 0px));
    /* Short enough to leave room between gaps on adjacent lines (see --cutie-inline-control-line-height) */
    line-height: 1.3;
    /* 2px (not 0.125em) so a filled gap's 4px border fits in it at any font size */
    padding: 2px 0.5em;
    margin: 0 0.25em;
    border: 2px solid var(--cutie-border);
    border-radius: 4px;
    background-color: var(--cutie-bg-alt);
    cursor: pointer;
    vertical-align: baseline;
    transition: border-color 0.2s, background-color 0.2s, border-style 0.2s;
  }

  .cutie-gap:focus {
    outline: var(--cutie-focus-ring);
    outline-offset: var(--cutie-focus-ring-offset);
  }

  .cutie-gap:hover {
    background-color: var(--cutie-bg-alt);
  }

  /*
   * A filled gap has a chosen option box's border (4px primary) in every
   * state, as a filled match slot; 2px less padding keeps its size
   */
  .cutie-gap--filled {
    border-color: var(--cutie-primary);
    border-width: 4px;
    padding: 0 calc(0.5em - 2px);
    background-color: var(--cutie-bg);
    cursor: grab;
  }

  .cutie-gap--filled:hover {
    border-color: var(--cutie-primary);
    background-color: var(--cutie-bg-alt);
  }

  .cutie-gap--selected {
    border-color: var(--cutie-primary);
    background-color: var(--cutie-bg-alt);
  }

  /* A target for the picked-up choice, filled or not: 2px dashed, at an empty gap's padding, so its size holds */
  .cutie-gap--drop-target {
    border: 2px dashed var(--cutie-primary);
    padding: 2px 0.5em;
    background-color: var(--cutie-bg);
  }

  .cutie-gap--drag-over {
    border: 2px dashed var(--cutie-primary);
    padding: 2px 0.5em;
    background-color: var(--cutie-bg-alt);
    transform: scale(1.05);
  }

  .cutie-gap--dragging {
    opacity: 0.5;
    cursor: grabbing;
  }

  /* Placeholder uses nbsp for consistent height */
  .cutie-gap-placeholder::before {
    content: '\\00a0\\00a0\\00a0\\00a0';
  }

  .cutie-gap-content {
    font-weight: 600;
  }

  .cutie-gap--error {
    border-color: var(--cutie-feedback-incorrect);
    background-color: var(--cutie-bg);
    color: var(--cutie-feedback-incorrect);
  }

  /* While a submission is pending */
  .cutie-gap-match-interaction--disabled:not(.cutie-gap-match-interaction--readonly) .cutie-gap--filled {
    background-color: var(--cutie-bg-alt);
    border-color: var(--cutie-border);
    cursor: default;
    opacity: 0.8;
  }

  .cutie-gap-match-interaction--disabled:not(.cutie-gap-match-interaction--readonly) .cutie-gap--filled:hover {
    background-color: var(--cutie-bg-alt);
    border-color: var(--cutie-border);
  }

  .cutie-gap-match-interaction--disabled:not(.cutie-gap-match-interaction--readonly) .cutie-gap:focus {
    outline: none;
  }

  /*
   * Read only (the response is final): every gap exactly as the learner left
   * it (a filled gap keeps its primary border and white fill, an empty one
   * its grey), with no hover; the gaps take focus for review
   */
  .cutie-gap-match-interaction--readonly .cutie-gap--filled,
  .cutie-gap-match-interaction--readonly .cutie-gap--filled:hover {
    border-color: var(--cutie-primary);
    background-color: var(--cutie-bg);
    cursor: default;
  }

  .cutie-gap-match-interaction--disabled .cutie-gap:not(.cutie-gap--filled) {
    cursor: default;
  }

  .cutie-gap-match-interaction--disabled .cutie-gap:not(.cutie-gap--filled):hover {
    border-color: var(--cutie-border);
    background-color: var(--cutie-bg-alt);
  }
`;

export const GAP_MATCH_INTERACTION_STYLES = `
  .cutie-gap-match-interaction {
    margin: 1em 0;
  }

  .cutie-gap-match-interaction .cutie-prompt {
    font-weight: 600;
    margin-bottom: 0.75em;
    color: var(--cutie-text);
  }

  .cutie-gap-match-choices {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5em;
    padding: 0.75em;
    margin-bottom: 1em;
    border: 2px solid var(--cutie-border);
    border-radius: 4px;
    background-color: var(--cutie-bg-alt);
    transition: border-color 0.2s, background-color 0.2s, border-style 0.2s;
    box-sizing: border-box;
    max-width: 100%;
  }

  /* Word bank drop target — border only, no fill (contains child elements) */
  .cutie-gap-match-choices--drop-target {
    border: 2px dashed var(--cutie-primary);
  }

  .cutie-gap-match-choices--drag-over {
    border: 2px dashed var(--cutie-primary);
  }

  .cutie-gap-text {
    display: inline-flex;
    align-items: center;
    padding: 0.5em 0.75em;
    border-radius: 4px;
    background-color: var(--cutie-bg);
    color: var(--cutie-text);
    font-weight: 600;
    font-size: inherit;
    font-family: inherit;
    cursor: grab;
    transition: transform 0.1s, box-shadow 0.2s, border-color 0.2s, background-color 0.2s;

    &:not(:disabled) {
      border: 2px solid var(--cutie-primary);
    }
  }

  .cutie-gap-text:hover {
    background-color: var(--cutie-bg-alt);
    border-color: var(--cutie-primary);
    color: var(--cutie-text);
  }

  .cutie-gap-text:focus {
    outline: var(--cutie-focus-ring);
    outline-offset: var(--cutie-focus-ring-offset);
  }

  .cutie-gap-text--selected {
    background-color: var(--cutie-bg-alt);
    border-color: var(--cutie-primary);
    color: var(--cutie-text);
  }

  .cutie-gap-text--dragging {
    opacity: 0.5;
    cursor: grabbing;
  }

  .cutie-gap-text--exhausted {
    opacity: 0.5;
    cursor: not-allowed;
    background-color: var(--cutie-bg-alt);
    border-color: var(--cutie-border);
  }

  .cutie-gap-text--exhausted:hover {
    background-color: var(--cutie-bg-alt);
    border-color: var(--cutie-border);
  }

  /* Read-only word bank: plain, but legible (no opacity) */
  .cutie-gap-text[disabled] {
    border: 2px solid var(--cutie-border);
    cursor: not-allowed;
    background-color: var(--cutie-bg-alt);
    border-color: var(--cutie-border);
  }

  .cutie-gap-text[disabled]:hover {
    background-color: var(--cutie-bg-alt);
    border-color: var(--cutie-border);
  }

  .cutie-gap-text[disabled]:focus {
    outline: none;
  }

  /*
   * Read only, the word bank is uniformly quiet: reference, not something to
   * act on. Every token muted alike (no used/unused distinction: the gaps
   * show what was used), normal weight.
   */
  .cutie-gap-match-interaction--readonly .cutie-gap-text,
  .cutie-gap-match-interaction--readonly .cutie-gap-text:hover {
    border: 2px solid var(--cutie-text-muted);
    background-color: var(--cutie-bg);
    color: var(--cutie-text-muted);
    font-weight: 400;
    opacity: 1;
    cursor: default;
  }

  .cutie-gap-img-content {
    max-height: 2em;
    max-width: 4em;
    object-fit: contain;
  }

  /*
   * QTI shared vocabulary: qti-choices-bottom|left|right reposition the word
   * bank relative to the content (qti-choices-top matches the default order).
   * Only the visual order changes — DOM order stays prompt, choices, content,
   * constraint, so screen-reader order is stable.
   */
  .cutie-gap-match-interaction.qti-choices-bottom {
    display: flex;
    flex-direction: column;
  }

  .cutie-gap-match-interaction.qti-choices-bottom > .cutie-gap-match-choices {
    order: 1;
    margin-bottom: 0;
    margin-top: 1em;
  }

  .cutie-gap-match-interaction.qti-choices-bottom > .cutie-constraint-text {
    order: 2;
  }

  .cutie-gap-match-interaction.qti-choices-left,
  .cutie-gap-match-interaction.qti-choices-right {
    display: grid;
    grid-template-areas: "prompt prompt" "choices content" "constraint constraint";
    grid-template-columns: minmax(10em, max-content) 1fr;
    column-gap: 1.5em;
    align-items: start;
  }

  .cutie-gap-match-interaction.qti-choices-right {
    grid-template-areas: "prompt prompt" "content choices" "constraint constraint";
    grid-template-columns: 1fr minmax(10em, max-content);
  }

  .cutie-gap-match-interaction.qti-choices-left > .cutie-prompt,
  .cutie-gap-match-interaction.qti-choices-right > .cutie-prompt {
    grid-area: prompt;
  }

  .cutie-gap-match-interaction.qti-choices-left > .cutie-gap-match-choices,
  .cutie-gap-match-interaction.qti-choices-right > .cutie-gap-match-choices {
    grid-area: choices;
    align-content: flex-start;
    margin-bottom: 0;
  }

  .cutie-gap-match-interaction.qti-choices-left > .cutie-gap-match-content,
  .cutie-gap-match-interaction.qti-choices-right > .cutie-gap-match-content {
    grid-area: content;
  }

  .cutie-gap-match-interaction.qti-choices-left > .cutie-constraint-text,
  .cutie-gap-match-interaction.qti-choices-right > .cutie-constraint-text {
    grid-area: constraint;
  }

  /*
   * Per-group word banks: when the choices span 2+ match-groups, or a group
   * has an authored heading, each group gets its own section (optional
   * heading over a bordered bank) inside a row. The row keeps the base
   * .cutie-gap-match-choices class so the qti-choices-* rules above position
   * it like a single bank; --multi-tray strips its own box chrome since each
   * bank inside draws its own border.
   */
  .cutie-gap-match-choices--multi-tray {
    display: flex;
    flex-wrap: wrap;
    gap: 1em;
    padding: 0;
    border: none;
    background-color: transparent;
  }

  /* A zero basis shares the row equally whatever the options' length, so long
   * options wrap inside their bank instead of pushing it onto its own line */
  .cutie-gap-match-bank {
    display: flex;
    flex-direction: column;
    flex: 1 1 0;
    min-width: 10em;
  }

  .cutie-gap-match-bank-heading {
    margin: 0 0 0.5em;
    font-size: 1em;
    font-weight: 600;
  }

  /* Fill the section so banks in a row share a height */
  .cutie-gap-match-choices--group {
    flex: 1 1 auto;
    align-content: flex-start;
    margin-bottom: 0;
  }

  /* Narrow space: stack word banks vertically instead of side by side */
  @container ${CONTENT_CONTAINER} (width < ${BANKS_MIN_WIDTH}) {
    .cutie-gap-match-choices--multi-tray {
      flex-direction: column;
    }

    .cutie-gap-match-bank {
      flex: 0 0 auto;
      min-width: unset;
      width: 100%;
    }
  }
`;
