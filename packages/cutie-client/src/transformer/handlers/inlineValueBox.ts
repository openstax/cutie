import type { StyleManager } from '../types.js';

/**
 * The read-only value box an inline control (a text entry, a drop-down)
 * gives way to once the response is final, in the control's role (a
 * textbox, or a combobox) and read only: the learner's value as text,
 * which wraps like text so it's never cut off, and stays focusable, so it's
 * described by its hint and mark (a disabled control can't take focus, and
 * neither a select nor an input can wrap). It takes the control's context
 * label (see contextLabels, data-cutie-value-box). Hidden until the caller
 * shows it in the control's place.
 */
export function createInlineValueBox(
  control: HTMLElement,
  role: 'textbox' | 'combobox',
  styleManager?: StyleManager,
): HTMLSpanElement {
  if (styleManager && !styleManager.hasStyle(INLINE_VALUE_STYLE_ID)) {
    styleManager.addStyle(INLINE_VALUE_STYLE_ID, INLINE_VALUE_STYLES);
  }
  const box = document.createElement('span');
  box.className = 'cutie-inline-value';
  box.id = `${control.id}-value`;
  // A combobox with no aria-controls: there is no popup to point at, read only
  // (ARIA 1.3 no longer requires it)
  box.setAttribute('role', role);
  box.setAttribute('aria-readonly', 'true');
  if (role === 'combobox') box.setAttribute('aria-expanded', 'false');
  box.setAttribute('data-cutie-not-label', '');
  box.tabIndex = 0;
  box.hidden = true;
  control.setAttribute('data-cutie-value-box', box.id);
  return box;
}

const INLINE_VALUE_STYLE_ID = 'cutie-inline-value';

/*
 * The control as the learner left it, read only: its 1px box and white fill
 * and the value, with no chevron or caret (which couldn't match the native
 * control the learner saw). It wraps: a short value moves to the next line
 * whole, a long one wraps inside it, never cut off.
 */
const INLINE_VALUE_STYLES = `
  .cutie-inline-value {
    display: inline-block;
    box-sizing: border-box;
    max-width: 100%;
    /* The control's own margins, so the sentence around it doesn't tighten on finishing */
    margin: 0 0.25em;
    padding: 0.125em 0.5em;
    border: 1px solid var(--cutie-border);
    border-radius: 3px;
    background-color: var(--cutie-bg);
    color: var(--cutie-text);
    line-height: 1.4;
    white-space: normal;
    overflow-wrap: anywhere;
    vertical-align: baseline;
  }

  .cutie-inline-value[hidden] {
    display: none;
  }

  .cutie-inline-value:empty::before {
    content: '\\00a0\\00a0\\00a0\\00a0\\00a0\\00a0';
  }

  .cutie-inline-value:focus-visible {
    outline: var(--cutie-focus-ring);
    outline-offset: var(--cutie-focus-ring-offset);
  }
`;
