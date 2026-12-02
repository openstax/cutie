import {
  createInvalidAttributeError,
  createMissingAttributeError,
} from '../../errors/errorDisplay.js';
import {
  createConstraintMessage,
  type NoticeConstraintMessage,
} from '../../errors/validationDisplay.js';
import { CONTENT_CONTAINER } from '../../styles/breakpoints.js';
import { addAriaDescribedBy, removeAriaDescribedBy } from '../../utils/aria.js';
import { announce } from '../../utils/liveRegion.js';
import { initializeRovingTabindex, updateRovingTabindex } from '../../utils/rovingTabindex.js';
import { registry } from '../registry.js';
import type { ElementHandler, InteractionState, ResponseAccessorOptions, TransformContext } from '../types.js';
import { answerMarkId, isAccepted, markAnswer, readCorrectResponse } from './evaluation/index.js';
import { getDefaultValue } from './responseUtils.js';

/**
 * Build constraint text describing the selection requirements.
 * Returns null when no instructional text is needed (e.g., single-select radio).
 */
function buildConstraintText(minChoices: number, maxChoices: number, isSingleSelect: boolean): string | null {
  if (isSingleSelect) {
    return minChoices > 0 ? 'Select an answer.' : null;
  }
  if (minChoices > 0 && minChoices === maxChoices) {
    return `Select ${minChoices} choice${minChoices === 1 ? '' : 's'}.`;
  }
  if (minChoices > 0 && maxChoices > 0) {
    return `Select between ${minChoices} and ${maxChoices} choices.`;
  }
  if (minChoices > 0) {
    return `Select at least ${minChoices} choice${minChoices === 1 ? '' : 's'}.`;
  }
  if (maxChoices > 0) {
    return `Select up to ${maxChoices} choice${maxChoices === 1 ? '' : 's'}.`;
  }
  return null;
}

/**
 * Cap a multi-select at max-choices, the way a match table caps its cells.
 * Once max-choices are checked, each unchecked choice stays focusable but is
 * aria-disabled, described by the reason, and its click is cancelled so it
 * never becomes checked. While the interaction is disabled, its inputs are
 * natively disabled instead.
 *
 * A refused click shows the reason as a notice in the constraint message, and
 * announces it, since the constraint isn't a live region. The notice is about
 * that click, not the response, so the next change clears it.
 *
 * Returns a sync function to call whenever the inputs' disabled state changes.
 */
function capSelections(
  inputs: HTMLInputElement[],
  maxChoices: number,
  reason: HTMLElement,
  constraint: NoticeConstraintMessage | undefined,
  context: TransformContext,
): () => void {
  const sync = () => {
    const full = inputs.filter((input) => input.checked).length >= maxChoices;
    for (const input of inputs) {
      // A read-only input is aria-disabled for its own reason (see readOnlyInputs)
      if (isReadOnly(input)) continue;
      if (full && !input.checked && !input.disabled) {
        input.setAttribute('aria-disabled', 'true');
        addAriaDescribedBy(input, reason.id);
      } else {
        input.removeAttribute('aria-disabled');
        removeAriaDescribedBy(input, reason.id);
      }
    }
  };

  for (const input of inputs) {
    input.addEventListener('click', (e) => {
      if (input.getAttribute('aria-disabled') !== 'true') return;
      e.preventDefault();
      const msg = reason.textContent ?? '';
      constraint?.showNotice(msg);
      announce(context, msg, 'assertive');
    });
    input.addEventListener('change', () => {
      constraint?.clearNotice();
      sync();
    });
  }

  sync();
  return sync;
}

/**
 * Make the inputs read-only while the response is final (interaction state
 * `'readonly'`), rather than natively disabled: a disabled checkbox or radio
 * loses its checked glyph's color and its focus, so the learner's own answer
 * would be hard to see and impossible to review from the keyboard. A read-only
 * input stays enabled and focusable, is aria-disabled, and every change is
 * cancelled (a click, Space, or an arrow key on a radio group, which the
 * browser turns into a click).
 *
 * Registered before any other click listener, so a cancelled click reaches
 * none of them (see capSelections).
 *
 * Returns a function setting whether the inputs are read-only.
 */
function readOnlyInputs(inputs: HTMLInputElement[]): (readOnly: boolean) => void {
  // The checked state the response was made read-only with. Cancelling a
  // click restores the clicked input; a radio's click also unchecks the
  // group's other radios first, and not every engine restores those, so they
  // are put back here.
  let held: boolean[] = [];

  for (const input of inputs) {
    input.addEventListener('click', (e) => {
      if (!isReadOnly(input)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      inputs.forEach((other, index) => {
        if (other !== input) other.checked = held[index] ?? other.checked;
      });
    });
  }

  return (readOnly: boolean) => {
    held = readOnly ? inputs.map((input) => input.checked) : [];
    for (const input of inputs) {
      if (readOnly) {
        input.dataset.readOnly = 'true';
        input.setAttribute('aria-disabled', 'true');
      } else if (input.dataset.readOnly) {
        delete input.dataset.readOnly;
        input.removeAttribute('aria-disabled');
      }
    }
  };
}

function isReadOnly(input: HTMLInputElement): boolean {
  return input.dataset.readOnly === 'true';
}

/**
 * The label of the nth choice (from 0) under the interaction's
 * qti-labels-decimal / -lower-alpha / -upper-alpha class and its
 * qti-labels-suffix-period / -parenthesis class: "A.", "1)", "c". Empty
 * without a label class.
 */
function choiceLabel(classes: string | null, index: number): string {
  const list = (classes ?? '').split(/\s+/);
  let label: string;
  if (list.includes('qti-labels-decimal')) {
    label = String(index + 1);
  } else if (list.includes('qti-labels-lower-alpha') || list.includes('qti-labels-upper-alpha')) {
    // a, b, … z, aa, ab, … as CSS lower-alpha counts
    label = '';
    for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
      label = String.fromCharCode(97 + ((n - 1) % 26)) + label;
    }
    if (list.includes('qti-labels-upper-alpha')) label = label.toUpperCase();
  } else {
    return '';
  }
  if (list.includes('qti-labels-suffix-period')) return `${label}.`;
  if (list.includes('qti-labels-suffix-parenthesis')) return `${label})`;
  return label;
}

/** Rendered or source feedback, block or inline */
const FEEDBACK = '.cutie-feedback-block, qti-feedback-block, .cutie-feedback-inline, qti-feedback-inline';
const BLOCK_FEEDBACK = '.cutie-feedback-block, qti-feedback-block';

/**
 * The ids of the parts of a choice's text that aren't feedback, for
 * aria-labelledby: the clean children of the text, descending into any
 * child that holds feedback. Elements keep (or get) an id; runs of bare text
 * are wrapped in a span to take one. Nothing moves, so nothing is drawn
 * differently.
 */
function labelParts(root: Element, idBase: string): string[] {
  const ids: string[] = [];
  let count = 0;
  const idFor = (element: Element) => {
    if (!element.id) element.id = `${idBase}-${++count}`;
    return element.id;
  };
  const walk = (parent: Element) => {
    for (const node of Array.from(parent.childNodes)) {
      if (node instanceof Element) {
        if (node.matches(FEEDBACK)) continue;
        if (node.querySelector(FEEDBACK)) walk(node);
        else ids.push(idFor(node));
      } else if (node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() !== '') {
        const span = document.createElement('span');
        node.replaceWith(span);
        span.appendChild(node);
        ids.push(idFor(span));
      }
    }
  };
  walk(root);
  return ids;
}

/** Interactive content a click on a choice reaches without selecting it */
const INTERACTIVE = 'a[href], button, input, select, textarea, summary, [contenteditable=""], [contenteditable="true"], [tabindex]';

/**
 * Build one choice, with the same markup in every state (in progress, retry,
 * finished):
 *
 * ```html
 * <div class="cutie-simple-choice">
 *   <input type="radio|checkbox" id="…" aria-labelledby="…-text">
 *   <div class="cutie-simple-choice-content" id="…-text">choice text</div>
 *   <!-- once answers are shown: the answer mark -->
 *   <div class="cutie-feedback-block">authored explanation</div>
 * </div>
 * ```
 *
 * In QTI, qti-simple-choice holds flow content (paragraphs, lists, tables,
 * feedback blocks), which neither a <label> nor a <span> may contain, so the
 * choice is a <div>. The input is named by the choice's text alone
 * (aria-labelledby), never by its feedback, which is a sibling block: a
 * direct qti-feedback-block child of the choice. A click anywhere else on the
 * choice clicks the input, as a label would; keyboard behavior stays the
 * native radio or checkbox's own.
 */
function createChoice(
  choiceElement: Element,
  choiceIdentifier: string,
  options: { type: string; name: string; responseIdentifier: string; context: TransformContext; label: string }
): { box: HTMLElement; input: HTMLInputElement } {
  const box = document.createElement('div');
  const choiceClasses = choiceElement.getAttribute('class');
  box.className = choiceClasses ? `cutie-simple-choice ${choiceClasses}` : 'cutie-simple-choice';

  const id = `cutie-choice-${options.responseIdentifier}-${choiceIdentifier}`;
  const input = document.createElement('input');
  input.type = options.type;
  input.name = options.name;
  input.value = choiceIdentifier;
  input.id = id;

  // The choice label ("A.", "1)"), as text in an element of its own, so it is
  // part of the input's name as it was inside the old label
  const prefix = document.createElement('span');
  prefix.className = 'cutie-simple-choice-prefix';
  prefix.id = `${id}-prefix`;
  prefix.textContent = options.label;

  const text = document.createElement('div');
  text.className = 'cutie-simple-choice-content';
  text.id = `${id}-text`;
  if (options.context.transformChildren) {
    text.appendChild(options.context.transformChildren(choiceElement));
  }
  // The choice's authored explanation: a sibling block, outside the name
  const feedback = Array.from(text.children).filter((child) =>
    child.matches(BLOCK_FEEDBACK));

  // Named by the label and the choice's text, never by feedback written
  // anywhere inside the text (e.g. a qti-feedback-inline)
  const nameParts = text.querySelector(FEEDBACK) ? labelParts(text, `${id}-text`) : [text.id];
  input.setAttribute('aria-labelledby', [prefix.id, ...nameParts].join(' '));

  box.append(prefix, input, text, ...feedback);

  box.addEventListener('click', (event) => {
    const target = event.target as Element | null;
    if (target === input || target?.closest(INTERACTIVE)) return;
    if (input.disabled) return;
    // As a label click: focus without the keyboard focus ring
    input.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
    input.click();
  });

  return { box, input };
}

/**
 * Handler for qti-choice-interaction elements
 * Supports both single-select (max-choices="1") and multi-select (max-choices > 1)
 * Required for Basic level QTI v3 certification
 */
class ChoiceInteractionHandler implements ElementHandler {
  canHandle(element: Element): boolean {
    return element.tagName.toLowerCase() === 'qti-choice-interaction';
  }

  transform(element: Element, context: TransformContext): DocumentFragment {
    const fragment = document.createDocumentFragment();

    // Register styles once
    if (context.styleManager && !context.styleManager.hasStyle('cutie-choice-interaction')) {
      context.styleManager.addStyle('cutie-choice-interaction', CHOICE_INTERACTION_STYLES);
    }

    // Get required attributes
    const responseIdentifier = element.getAttribute('response-identifier');
    if (!responseIdentifier) {
      fragment.appendChild(createMissingAttributeError('qti-choice-interaction', 'response-identifier'));
      return fragment;
    }

    const maxChoicesAttr = element.getAttribute('max-choices') ?? '1';

    const maxChoices = parseInt(maxChoicesAttr, 10);
    if (isNaN(maxChoices)) {
      fragment.appendChild(createInvalidAttributeError('qti-choice-interaction', 'max-choices', maxChoicesAttr, 'Value must be a number'));
      return fragment;
    }

    // Parse optional min-choices attribute
    const minChoicesAttr = element.getAttribute('min-choices');
    const minChoices = minChoicesAttr ? parseInt(minChoicesAttr, 10) : 0;

    // Determine if this is single-select (radio) or multi-select (checkbox)
    const isSingleSelect = maxChoices === 1;
    const inputType = isSingleSelect ? 'radio' : 'checkbox';
    const inputName = `choice-${responseIdentifier}`;

    // Create container for the interaction
    const container = document.createElement('div');
    const sourceClasses = element.getAttribute('class');
    container.className = sourceClasses
      ? `cutie-choice-interaction ${sourceClasses}`
      : 'cutie-choice-interaction';
    container.setAttribute('data-response-identifier', responseIdentifier);
    container.setAttribute('data-max-choices', maxChoicesAttr);

    // Process children to find prompt and simple-choice elements
    const children = Array.from(element.children);
    const promptElement = children.find(
      (child) => child.tagName.toLowerCase() === 'qti-prompt'
    );
    const choiceElements = children.filter(
      (child) => child.tagName.toLowerCase() === 'qti-simple-choice'
    );

    // Use fieldset for better accessibility (groups related form controls)
    const choicesContainer = document.createElement('fieldset');
    choicesContainer.className = 'cutie-simple-choice-group';

    // Handle deprecated orientation attribute — only if no vocab class present
    const orientation = element.getAttribute('orientation');
    if (orientation === 'horizontal' && !sourceClasses?.includes('qti-orientation-')) {
      container.classList.add('qti-orientation-horizontal');
    }

    // Add legend if prompt is present
    if (promptElement && context.transformChildren) {
      const legend = document.createElement('legend');
      legend.className = 'cutie-prompt';
      const promptContent = context.transformChildren(promptElement);
      legend.appendChild(promptContent);
      choicesContainer.appendChild(legend);
    }

    // Process each simple-choice element
    const inputElements: HTMLInputElement[] = [];
    const acceptedIds = new Set<string>();
    for (const choiceElement of choiceElements) {
      const choiceIdentifier = choiceElement.getAttribute('identifier');
      if (!choiceIdentifier) {
        console.warn('qti-simple-choice missing identifier attribute, skipping');
        continue;
      }

      // The choice is a block container, the same in every state (see
      // createChoice): QTI choice content is flow content, which a <label>
      // can't hold, and the input is named by the choice's text alone
      const { box, input } = createChoice(choiceElement, choiceIdentifier, {
        type: inputType,
        name: inputName,
        responseIdentifier,
        context,
        label: choiceLabel(sourceClasses, inputElements.length),
      });
      if (isAccepted(choiceElement)) acceptedIds.add(choiceIdentifier);
      inputElements.push(input);
      choicesContainer.appendChild(box);
    }

    // Apply grid layout for stacking classes (qti-choices-stacking-N where N=1-5)
    const stackingMatch = sourceClasses?.match(/qti-choices-stacking-(\d)/);
    if (stackingMatch) {
      const cols = parseInt(stackingMatch[1], 10);
      if (cols > 1) {
        const isHorizontal =
          sourceClasses?.includes('qti-orientation-horizontal') ||
          (!sourceClasses?.includes('qti-orientation-') && orientation === 'horizontal');
        const rows = Math.ceil(choiceElements.length / cols);

        choicesContainer.style.display = 'grid';
        choicesContainer.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;

        if (!isHorizontal) {
          // Vertical (default): column-major flow ("reverse N" reading order)
          choicesContainer.style.gridTemplateRows = `repeat(${rows}, auto)`;
          choicesContainer.style.gridAutoFlow = 'column';
        }

        // Legend (prompt) spans all columns
        const legend = choicesContainer.querySelector('legend');
        if (legend) {
          legend.style.gridColumn = '1 / -1';
        }
      }
    }

    container.appendChild(choicesContainer);

    // The correct response of a finished attempt, when the delivery options show it
    const correctResponse = readCorrectResponse(element, responseIdentifier, context.styleManager);

    // Add constraint text if applicable
    let constraint: NoticeConstraintMessage | undefined;
    const minSelectionsMessage = element.getAttribute('data-min-selections-message');
    const maxSelectionsMessage = element.getAttribute('data-max-selections-message');
    const hintText = buildConstraintText(minChoices, maxChoices, isSingleSelect);
    if (hintText) {
      constraint = createConstraintMessage(
        `constraint-${responseIdentifier}`,
        hintText,
        context.styleManager,
      );
      container.appendChild(constraint.element);

      // Link fieldset to constraint text for screen readers
      const existingDescribedBy = choicesContainer.getAttribute('aria-describedby');
      choicesContainer.setAttribute(
        'aria-describedby',
        existingDescribedBy
          ? `${existingDescribedBy} ${constraint.element.id}`
          : constraint.element.id
      );
    }

    // Initialize with default value(s) from response declaration if present
    const defaultValue = getDefaultValue(element.ownerDocument, responseIdentifier);
    if (defaultValue !== null) {
      const defaultValues = Array.isArray(defaultValue) ? defaultValue : [defaultValue];
      for (const input of inputElements) {
        if (defaultValues.includes(input.value)) {
          input.checked = true;
        }
      }
    }

    // Draw the correct answer: a choice in the key gets its mark, in its own
    // box, right after the choice's text and before its explanation: the only
    // change to the choice's markup once answers are shown. The mark follows
    // what it marks, outside the input's name, and describes the input, which
    // stays focusable. It's drawn on the first line, or on a line of its own
    // at the top of a narrow box.
    if (correctResponse) {
      container.classList.add('cutie-choice-interaction--answers-shown');
      inputElements.forEach((input, index) => {
        const box = input.closest<HTMLElement>('.cutie-simple-choice');
        const text = box?.querySelector(':scope > .cutie-simple-choice-content');
        if (!box || !text) return;

        const mark = markAnswer({
          host: box,
          describes: input,
          facts: {
            yours: input.checked,
            correct: correctResponse.includes(input.value),
            accepted: acceptedIds.has(input.value),
          },
          placement: 'block',
          id: answerMarkId(responseIdentifier, index),
        });
        if (mark) text.after(mark);
      });
    }

    // While the response is final, the inputs are read-only rather than disabled
    const setReadOnly = readOnlyInputs(inputElements);

    // For single-select (radio), use roving tabindex to ensure Tab always
    // enters the group at the correct radio. Without this, browsers remember
    // a previously-focused radio position and return to it even across DOM
    // rebuilds, which can cause Tab to land on the wrong choice.
    if (isSingleSelect) {
      const radioMap = new Map(inputElements.map((input) => [input.value, input]));
      const checkedRadio = inputElements.find((input) => input.checked);
      if (checkedRadio) {
        updateRovingTabindex(radioMap, checkedRadio);
      } else {
        initializeRovingTabindex(radioMap);
      }
      inputElements.forEach((input) => {
        input.addEventListener('change', () => {
          if (input.checked) updateRovingTabindex(radioMap, input);
        });
      });
    }

    // Cap a multi-select at max-choices
    let syncCap: (() => void) | undefined;
    if (!isSingleSelect && maxChoices > 0) {
      const reason = document.createElement('span');
      reason.id = `cutie-choice-max-reason-${responseIdentifier}`;
      reason.hidden = true;
      reason.textContent = maxSelectionsMessage ?? 'The maximum number of choices has been selected.';
      container.appendChild(reason);

      syncCap = capSelections(inputElements, maxChoices, reason, constraint, context);
    }

    // Register response accessor with itemState
    if (context.itemState) {
      const getResponse = (): string | string[] | null => {
        const checked = inputElements.filter((input) => input.checked);
        if (checked.length === 0) {
          return null;
        }
        if (isSingleSelect) {
          return checked[0]?.value ?? null;
        } else {
          return checked.map((input) => input.value);
        }
      };

      const checkValidity = () => {
        const checkedCount = inputElements.filter((input) => input.checked).length;
        return (minChoices <= 0 || checkedCount >= minChoices) &&
               (maxChoices <= 0 || isSingleSelect || checkedCount <= maxChoices);
      };

      const clearErrors = () => {
        choicesContainer.removeAttribute('aria-invalid');
        constraint?.setError(false);
        if (hintText) constraint?.setText(hintText);
      };

      const showErrors = () => {
        choicesContainer.setAttribute('aria-invalid', 'true');
        constraint?.setError(true);

        const checkedCount = inputElements.filter((inp) => inp.checked).length;
        if (!isSingleSelect && maxChoices > 0 && checkedCount > maxChoices) {
          const msg = maxSelectionsMessage ?? hintText;
          if (msg) {
            constraint?.setText(msg);
            announce(context, msg, 'assertive');
          }
        } else if (minChoices > 0 && checkedCount < minChoices) {
          const msg = minSelectionsMessage ?? hintText;
          if (msg) {
            constraint?.setText(msg);
            announce(context, msg, 'assertive');
          }
        }
      };

      const accessor = (options?: ResponseAccessorOptions) => {
        const value = getResponse();
        const valid = checkValidity();
        if (!options?.silent) {
          if (valid) { clearErrors(); } else { showErrors(); }
        }
        return { value, valid };
      };

      context.itemState.registerResponse(responseIdentifier, accessor);

      // Real-time validation on user interaction
      inputElements.forEach((input) => {
        input.addEventListener('change', () => {
          context.itemState?.notifyResponseChange();
          if (checkValidity()) {
            clearErrors();
          } else {
            // Show max error in real-time when over-selecting
            const checkedCount = inputElements.filter((inp) => inp.checked).length;
            if (!isSingleSelect && maxChoices > 0 && checkedCount > maxChoices) {
              showErrors();
            }
          }
        });
      });

      // Observe interaction enabled state changes
      const updateInteractionState = (state: { interactionState: InteractionState }) => {
        const readOnly = state.interactionState === 'readonly';
        container.classList.toggle('cutie-choice-interaction--readonly', readOnly);
        inputElements.forEach((input) => {
          input.disabled = state.interactionState === 'disabled';
        });
        setReadOnly(readOnly);
        syncCap?.();
        // Chosen, once final: the box around each checked input (see cutie-simple-choice--chosen)
        inputElements.forEach((input) => {
          input.closest('.cutie-simple-choice')?.classList.toggle('cutie-simple-choice--chosen', readOnly && input.checked);
        });
      };

      context.itemState.addObserver(updateInteractionState);

      // Set initial state
      updateInteractionState({ interactionState: context.itemState.interactionState });
    }

    fragment.appendChild(container);
    return fragment;
  }
}

// Register with priority 50 (after specific handlers, before unsupported catch-all)
registry.register('choice-interaction', new ChoiceInteractionHandler(), 50);

/**
 * CSS styles for choice interaction
 * Uses fieldset/legend for accessible grouping of related form controls
 */
const CHOICE_INTERACTION_STYLES = `
  .cutie-choice-interaction {
    margin: 1em 0;
  }

  .cutie-choice-interaction .cutie-prompt {
    font-weight: 600;
    margin-bottom: 0.75em;
    color: var(--cutie-text);
  }

  .cutie-choice-interaction .cutie-simple-choice-group {
    display: flex;
    flex-direction: column;
    gap: 0.5em;
  }

  .cutie-choice-interaction.qti-orientation-horizontal .cutie-simple-choice-group {
    flex-direction: row;
    flex-wrap: wrap;
  }

  /* Remove default fieldset styling for clean appearance */
  .cutie-choice-interaction fieldset.cutie-simple-choice-group {
    border: none;
    padding: 0;
    margin: 0;
    min-width: 0;
  }

  .cutie-choice-interaction fieldset.cutie-simple-choice-group legend.cutie-prompt {
    padding: 0;
    margin-bottom: 0.75em;
    font-weight: 600;
    color: var(--cutie-text);
  }

  /*
   * A choice: a block container (see createChoice) laid out on a grid, the
   * same in every state: an optional choice label (::before), the input, the
   * choice text, then, under the text, the choice's explanation. Once answers
   * are shown its mark joins it (see below). Empty tracks collapse, so the
   * spacing is on the items, not a gap.
   */
  .cutie-choice-interaction .cutie-simple-choice {
    display: grid;
    /*
     * The text track never shrinks below its longest word (as the flex
     * layout before it): in a column narrower than that the box overflows,
     * as it did, rather than clip the option text
     */
    grid-template-columns: auto auto minmax(min-content, 1fr);
    grid-template-areas:
      "prefix control text"
      ". . feedback";
    align-items: start;
    padding: calc(0.7em + 2px) calc(1em + 2px);
    border: 2px solid var(--cutie-border);
    border-radius: 4px;
    background-color: var(--cutie-bg);
    cursor: pointer;
    transition: background-color 0.2s, border-color 0.2s;
  }

  .cutie-choice-interaction .cutie-simple-choice > input {
    grid-area: control;
    /* The radio or checkbox's own 3px end margin, then 0.5em, as before */
    margin: 0.25em calc(0.5em + 3px) 0 0;
    flex-shrink: 0;
    cursor: pointer;
  }

  .cutie-choice-interaction .cutie-simple-choice > .cutie-simple-choice-content {
    grid-area: text;
    cursor: pointer;
    line-height: 1.5;
    font-weight: 600;
  }

  /* The choice's authored explanation: under the text, as body text */
  .cutie-choice-interaction .cutie-simple-choice > :is(.cutie-feedback-block, qti-feedback-block) {
    grid-area: feedback;
    margin-top: 1em;
    font-weight: 400;
  }

  /*
   * A grid item doesn't collapse margins with its children, so the
   * explanation's own first and last block margins are reset (as inside the
   * choice text) and its top margin is the paragraph spacing those collapsed
   * to before (1em), whatever the explanation is written as
   */
  .cutie-choice-interaction .cutie-simple-choice > :is(.cutie-feedback-block, qti-feedback-block) > :first-child {
    margin-top: 0;
  }

  .cutie-choice-interaction .cutie-simple-choice > :is(.cutie-feedback-block, qti-feedback-block) > :last-child {
    margin-bottom: 0;
  }

  .cutie-choice-interaction .cutie-simple-choice:hover {
    background-color: var(--cutie-bg-alt);
  }

  /* Selected state — outline mode (border only, no colored background) */
  .cutie-choice-interaction .cutie-simple-choice:has(> input:checked) {
    border-color: var(--cutie-primary);
    border-width: 4px;
    padding: 0.7em 1em;
  }

  .cutie-choice-interaction .cutie-simple-choice:has(> input:checked):hover {
    border-color: var(--cutie-primary);
  }

  /* Disabled state (a pending submission) */
  .cutie-choice-interaction .cutie-simple-choice:has(> input:disabled) {
    background-color: var(--cutie-bg-alt);
    border-color: var(--cutie-border);
    cursor: not-allowed;
  }

  .cutie-choice-interaction .cutie-simple-choice:has(> input:disabled):hover {
    background-color: var(--cutie-bg-alt);
    border-color: var(--cutie-border);
  }

  /* The box draws the focus ring for its input */
  .cutie-choice-interaction .cutie-simple-choice > input:focus-visible {
    outline: none;
  }

  .cutie-choice-interaction .cutie-simple-choice:has(> input:disabled) :is(input, .cutie-simple-choice-content) {
    cursor: not-allowed;
  }

  /* Only for keyboard focus (:focus-visible): a click on the choice, as on a label, shows no ring */
  .cutie-choice-interaction .cutie-simple-choice:has(> input:focus-visible) {
    outline: var(--cutie-focus-ring);
    outline-offset: var(--cutie-focus-ring-offset);
  }

  /*
   * A choice refused by max-choices (aria-disabled, still focusable), as
   * opposed to every choice of a disabled interaction (natively disabled).
   */
  .cutie-choice-interaction .cutie-simple-choice:has(> input[aria-disabled="true"]),
  .cutie-choice-interaction .cutie-simple-choice:has(> input[aria-disabled="true"]) :is(input, .cutie-simple-choice-content) {
    cursor: not-allowed;
  }

  .cutie-choice-interaction .cutie-simple-choice:has(> input[aria-disabled="true"]) > input {
    opacity: 0.4;
  }

  /* Block content (e.g. <p>) lines up with the input like bare text does */
  .cutie-choice-interaction .cutie-simple-choice-content > :first-child {
    margin-top: 0;
  }

  .cutie-choice-interaction .cutie-simple-choice-content > :last-child {
    margin-bottom: 0;
  }

  .cutie-choice-interaction .cutie-simple-choice-content :is(qti-feedback-inline, .cutie-feedback-inline) {
    font-weight: 400;
  }

  /* ── Read only (the response is final) ───────────────────────── */

  /*
   * Exactly as the learner left it: the 2px grey box, and the 4px primary
   * border and checked input on a chosen one (the inputs stay enabled,
   * aria-disabled with changes cancelled, so the checked glyph keeps its
   * color and the learner can review the choices from the keyboard). No
   * fill and no hover: nothing invites a click.
   */
  .cutie-choice-interaction--readonly .cutie-simple-choice,
  .cutie-choice-interaction--readonly .cutie-simple-choice > input,
  .cutie-choice-interaction--readonly .cutie-simple-choice > .cutie-simple-choice-content {
    cursor: default;
  }

  .cutie-choice-interaction--readonly .cutie-simple-choice:hover {
    background-color: var(--cutie-bg);
  }

  .cutie-choice-interaction--readonly .cutie-simple-choice:has(> input[aria-disabled="true"]) > input {
    opacity: 1;
  }

  /* ── Answers shown (finished attempt) ───────────────────────── */

  /*
   * A choice in the key gets its mark, in its own box after its text (see
   * markAnswer): the only change to the markup. Two signals, each one shape
   * (see correctAnswerDisplay.ts):
   * - Chosen: the checked input and the primary border, as while answering.
   * - In the answer key: "Correct answer" on the first line, at its inline
   *   end; a missed one (in the key, not chosen) keeps its 2px grey border.
   * So a right pick has both, a wrong pick only the first, a missed answer
   * only the second. An option with neither (not chosen, not in the key)
   * steps back: its border turns a lighter grey (the border color mixed
   * halfway into the background, so it follows a theme, light or dark), at
   * the same width, so nothing moves. Read only, it is an inactive control
   * (no 3:1 needed); forced colors draw it in their own border color.
   */
  .cutie-choice-interaction {
    /* Room "Correct answer" takes on an option's first line */
    --cutie-choice-mark-width: 7.75em;
  }

  .cutie-choice-interaction .cutie-simple-choice {
    position: relative;
  }

  .cutie-choice-interaction--answers-shown .cutie-simple-choice:not([data-cutie-answer]) {
    border-color: color-mix(in srgb, var(--cutie-border) 50%, var(--cutie-bg));
  }

  /*
   * "Correct answer" on the first line, at its inline end, at the option
   * text's size and weight (the box's padding). A float at the start of the
   * choice text keeps that first line clear of it; later lines and the
   * explanation use the full width.
   */
  .cutie-choice-interaction .cutie-simple-choice > .cutie-answer-mark--block {
    position: absolute;
    inset-block-start: calc(0.7em + 2px);
    inset-inline-end: calc(1em + 2px);
    text-align: end;
  }

  .cutie-choice-interaction .cutie-simple-choice:has(> input:checked) > .cutie-answer-mark--block {
    inset-block-start: 0.7em;
    inset-inline-end: 1em;
  }

  .cutie-choice-interaction .cutie-simple-choice:has(> .cutie-answer-mark--block) > .cutie-simple-choice-content::before {
    content: '';
    float: inline-end;
    width: var(--cutie-choice-mark-width);
    height: 1lh;
  }

  /*
   * Only where a box is genuinely narrow (under about 20em: too narrow to
   * keep a useful run of option text, about 8em, beside the label on its
   * first line) does the label take its own row, at the top of the box, at
   * the inline end, above the option text and its explanation, so the
   * option text never wraps for it. Only that box grows; every other box
   * keeps its in-progress shape. A box's width isn't queryable without
   * scoping the choice-label counters, so it is worked out from the item's
   * width and the number of grid columns. Options in a horizontal row sized
   * to their text have no room to spare at any width: a labelled one always
   * takes the label above (and a row with one may step its top edge there,
   * rather than reshape every option).
   */
  @container ${CONTENT_CONTAINER} (width < 20em) {
    .cutie-choice-interaction .cutie-simple-choice-group > .cutie-simple-choice > .cutie-answer-mark--block {
      position: static;
      grid-area: mark;
      justify-self: end;
      text-align: end;
    }

    .cutie-choice-interaction .cutie-simple-choice-group > .cutie-simple-choice:has(> .cutie-answer-mark--block) {
      grid-template-areas:
        "mark mark mark"
        "prefix control text"
        ". . feedback";
    }

    .cutie-choice-interaction .cutie-simple-choice-group > .cutie-simple-choice:has(> .cutie-answer-mark--block) > .cutie-simple-choice-content::before {
      display: none;
    }
  }

  @container ${CONTENT_CONTAINER} (width < 40.5em) {
    .cutie-choice-interaction .cutie-simple-choice-group[style*="grid-template-columns: repeat(2,"] > .cutie-simple-choice > .cutie-answer-mark--block {
      position: static;
      grid-area: mark;
      justify-self: end;
      text-align: end;
    }

    .cutie-choice-interaction .cutie-simple-choice-group[style*="grid-template-columns: repeat(2,"] > .cutie-simple-choice:has(> .cutie-answer-mark--block) {
      grid-template-areas:
        "mark mark mark"
        "prefix control text"
        ". . feedback";
    }

    .cutie-choice-interaction .cutie-simple-choice-group[style*="grid-template-columns: repeat(2,"] > .cutie-simple-choice:has(> .cutie-answer-mark--block) > .cutie-simple-choice-content::before {
      display: none;
    }

    /* The other options keep their in-progress shape: aligned on their text, not stretched */
    .cutie-choice-interaction .cutie-simple-choice-group[style*="grid-template-columns: repeat(2,"]:has(> .cutie-simple-choice > .cutie-answer-mark--block) {
      align-items: last baseline;
    }
  }

  @container ${CONTENT_CONTAINER} (width < 61em) {
    .cutie-choice-interaction .cutie-simple-choice-group[style*="grid-template-columns: repeat(3,"] > .cutie-simple-choice > .cutie-answer-mark--block {
      position: static;
      grid-area: mark;
      justify-self: end;
      text-align: end;
    }

    .cutie-choice-interaction .cutie-simple-choice-group[style*="grid-template-columns: repeat(3,"] > .cutie-simple-choice:has(> .cutie-answer-mark--block) {
      grid-template-areas:
        "mark mark mark"
        "prefix control text"
        ". . feedback";
    }

    .cutie-choice-interaction .cutie-simple-choice-group[style*="grid-template-columns: repeat(3,"] > .cutie-simple-choice:has(> .cutie-answer-mark--block) > .cutie-simple-choice-content::before {
      display: none;
    }

    /* The other options keep their in-progress shape: aligned on their text, not stretched */
    .cutie-choice-interaction .cutie-simple-choice-group[style*="grid-template-columns: repeat(3,"]:has(> .cutie-simple-choice > .cutie-answer-mark--block) {
      align-items: last baseline;
    }
  }

  @container ${CONTENT_CONTAINER} (width < 81.5em) {
    .cutie-choice-interaction .cutie-simple-choice-group[style*="grid-template-columns: repeat(4,"] > .cutie-simple-choice > .cutie-answer-mark--block {
      position: static;
      grid-area: mark;
      justify-self: end;
      text-align: end;
    }

    .cutie-choice-interaction .cutie-simple-choice-group[style*="grid-template-columns: repeat(4,"] > .cutie-simple-choice:has(> .cutie-answer-mark--block) {
      grid-template-areas:
        "mark mark mark"
        "prefix control text"
        ". . feedback";
    }

    .cutie-choice-interaction .cutie-simple-choice-group[style*="grid-template-columns: repeat(4,"] > .cutie-simple-choice:has(> .cutie-answer-mark--block) > .cutie-simple-choice-content::before {
      display: none;
    }

    /* The other options keep their in-progress shape: aligned on their text, not stretched */
    .cutie-choice-interaction .cutie-simple-choice-group[style*="grid-template-columns: repeat(4,"]:has(> .cutie-simple-choice > .cutie-answer-mark--block) {
      align-items: last baseline;
    }
  }

  @container ${CONTENT_CONTAINER} (width < 102em) {
    .cutie-choice-interaction .cutie-simple-choice-group[style*="grid-template-columns: repeat(5,"] > .cutie-simple-choice > .cutie-answer-mark--block {
      position: static;
      grid-area: mark;
      justify-self: end;
      text-align: end;
    }

    .cutie-choice-interaction .cutie-simple-choice-group[style*="grid-template-columns: repeat(5,"] > .cutie-simple-choice:has(> .cutie-answer-mark--block) {
      grid-template-areas:
        "mark mark mark"
        "prefix control text"
        ". . feedback";
    }

    .cutie-choice-interaction .cutie-simple-choice-group[style*="grid-template-columns: repeat(5,"] > .cutie-simple-choice:has(> .cutie-answer-mark--block) > .cutie-simple-choice-content::before {
      display: none;
    }

    /* The other options keep their in-progress shape: aligned on their text, not stretched */
    .cutie-choice-interaction .cutie-simple-choice-group[style*="grid-template-columns: repeat(5,"]:has(> .cutie-simple-choice > .cutie-answer-mark--block) {
      align-items: last baseline;
    }
  }

  .cutie-choice-interaction.qti-orientation-horizontal .cutie-simple-choice-group:not([style*="grid"]) > .cutie-simple-choice > .cutie-answer-mark--block {
    position: static;
    grid-area: mark;
    justify-self: end;
    text-align: end;
  }

  .cutie-choice-interaction.qti-orientation-horizontal .cutie-simple-choice-group:not([style*="grid"]) > .cutie-simple-choice:has(> .cutie-answer-mark--block) {
    grid-template-areas:
      "mark mark mark"
      "prefix control text"
      ". . feedback";
  }

  .cutie-choice-interaction.qti-orientation-horizontal .cutie-simple-choice-group:not([style*="grid"]) > .cutie-simple-choice:has(> .cutie-answer-mark--block) > .cutie-simple-choice-content::before {
    display: none;
  }

  /* The other options keep their in-progress shape: aligned on their text, not stretched */
  .cutie-choice-interaction.qti-orientation-horizontal .cutie-simple-choice-group:not([style*="grid"]):has(> .cutie-simple-choice > .cutie-answer-mark--block) {
    align-items: last baseline;
  }

  .cutie-choice-interaction .cutie-simple-choice-group[style*="grid"] > .cutie-simple-choice > .cutie-answer-mark--block .cutie-answer-tag--key {
    white-space: normal;
  }

  /* ── Choice label vocabulary classes ─────────────────────────── */

  /*
   * The choice label ("A.", "1)", from qti-labels-* and qti-labels-suffix-*)
   * is real text in an element of its own (see choiceLabel), which names the
   * input together with the choice text ("A. Alpha")
   */
  .cutie-choice-interaction .cutie-simple-choice > .cutie-simple-choice-prefix {
    grid-area: prefix;
  }

  .cutie-choice-interaction .cutie-simple-choice > .cutie-simple-choice-prefix:not(:empty) {
    display: inline-block;
    min-width: 1.5em;
    margin-inline-end: 0.5em;
    text-align: right;
    font-weight: 600;
    line-height: 1.5;
  }

  /* ── Hidden input control ──────────────────────────────── */

  .cutie-choice-interaction.qti-input-control-hidden .cutie-simple-choice input {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    border: 0;
  }
`;
