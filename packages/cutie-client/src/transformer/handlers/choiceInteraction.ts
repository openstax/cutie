import {
  createInvalidAttributeError,
  createMissingAttributeError,
} from '../../errors/errorDisplay.js';
import {
  createConstraintMessage,
  type NoticeConstraintMessage,
} from '../../errors/validationDisplay.js';
import { addAriaDescribedBy, removeAriaDescribedBy } from '../../utils/aria.js';
import { announce } from '../../utils/liveRegion.js';
import { isReadOnly, readOnlyInputs } from '../../utils/readOnlyInputs.js';
import { initializeRovingTabindex, updateRovingTabindex } from '../../utils/rovingTabindex.js';
import { registry } from '../registry.js';
import type { ElementHandler, InteractionState, ResponseAccessorOptions, TransformContext } from '../types.js';
import { applyChoiceLayout, CHOICE_GAP_EM } from './choiceLayout.js';
import { answerMarkParts, keyAnswerOf, markAnswer, optionAnswerFacts, readCorrectResponse } from './evaluation/index.js';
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
 * unavailable: aria-disabled, described by the reason (see
 * syncAvailability), and its click is cancelled so it never becomes checked.
 * While the interaction is disabled, its inputs are natively disabled instead.
 *
 * A refused click shows the reason as a notice in the constraint message, and
 * announces it, since the constraint isn't a live region. The notice is about
 * that click, not the response, so the next change clears it.
 *
 * Calls onChange after each change; returns whether an input is unavailable.
 */
function capSelections(
  inputs: HTMLInputElement[],
  maxChoices: number,
  reason: HTMLElement,
  constraint: NoticeConstraintMessage | undefined,
  context: TransformContext,
  onChange: () => void,
): (input: HTMLInputElement) => boolean {
  const unavailable = (input: HTMLInputElement) =>
    !input.checked && !input.disabled && inputs.filter((other) => other.checked).length >= maxChoices;

  for (const input of inputs) {
    input.addEventListener('click', (e) => {
      // The click has already checked the input: judge it as it was, by its
      // unavailable mark (a read-only input's click never gets here)
      if (input.getAttribute('aria-disabled') !== 'true' || isReadOnly(input)) return;
      e.preventDefault();
      const msg = reason.textContent ?? '';
      constraint?.showNotice(msg);
      announce(context, msg, 'assertive');
    });
    input.addEventListener('change', () => {
      constraint?.clearNotice();
      onChange();
    });
  }

  return unavailable;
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

/** Interactive content a click on a choice reaches without selecting it */
const INTERACTIVE = 'a[href], button, input, select, textarea, summary, [contenteditable=""], [contenteditable="true"], [tabindex]';

/**
 * Build one choice, with the same markup in every state (in progress, retry,
 * finished):
 *
 * ```html
 * <div class="cutie-simple-choice">
 *   <span class="cutie-simple-choice-prefix" id="…-prefix">A.</span>
 *   <input type="radio|checkbox" id="…" aria-labelledby="…-prefix …-text">
 *   <div class="cutie-simple-choice-content">
 *     <!-- once answers are shown: the answer mark -->
 *     <div class="cutie-simple-choice-text" id="…-text">
 *       choice text, with any feedback where the author put it
 *     </div>
 *   </div>
 * </div>
 * ```
 *
 * In QTI, qti-simple-choice holds flow content (paragraphs, lists, tables,
 * feedback), which neither a <label> nor a <span> may contain, so the choice
 * is a <div>. The input is named by its label and the whole choice text,
 * feedback included (feedback is also announced on its own when shown), and
 * never by the mark, which sits next to the text, not in it. A
 * click anywhere else on the choice clicks the input, as a label would;
 * keyboard behavior stays the native radio or checkbox's own.
 */
function createChoice(
  choiceElement: Element,
  choiceIdentifier: string,
  options: { type: string; name: string; responseIdentifier: string; context: TransformContext; label: string }
): { box: HTMLElement; input: HTMLInputElement } {
  const box = document.createElement('div');
  const choiceClasses = choiceElement.getAttribute('class');
  box.className = choiceClasses ? `cutie-simple-choice ${choiceClasses}` : 'cutie-simple-choice';

  const ids = options.context.ids;
  const input = document.createElement('input');
  input.type = options.type;
  input.name = options.name;
  input.value = choiceIdentifier;
  input.id = ids.id('choice', options.responseIdentifier, choiceIdentifier);

  // The choice label ("A.", "1)"), as text in an element of its own, so it is
  // part of the input's name as it was inside the old label
  const prefix = document.createElement('span');
  prefix.className = 'cutie-simple-choice-prefix';
  prefix.id = ids.id('choice', options.responseIdentifier, choiceIdentifier, 'prefix');
  prefix.textContent = options.label;

  const content = document.createElement('div');
  content.className = 'cutie-simple-choice-content';
  const text = document.createElement('div');
  text.className = 'cutie-simple-choice-text';
  text.id = ids.id('choice', options.responseIdentifier, choiceIdentifier, 'text');
  if (options.context.transformChildren) {
    text.appendChild(options.context.transformChildren(choiceElement));
  }
  content.append(text);
  input.setAttribute('aria-labelledby', `${prefix.id} ${text.id}`);

  box.append(prefix, input, content);

  box.addEventListener('click', (event) => {
    const target = event.target as Element | null;
    // The nearest interactive element, or the choice itself if there's none
    // inside it: the search stops at the choice, so a focusable host wrapper
    // (tabindex="-1") above the item doesn't swallow the click
    if (target?.closest(`${INTERACTIVE}, .cutie-simple-choice`) !== box) return;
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
    const inputName = context.ids.id('choice-name', responseIdentifier);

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

    // The orientation attribute (a QTI v3 rendering hint; the vocabulary class takes precedence)
    const orientation = element.getAttribute('orientation');
    if ((orientation === 'horizontal' || orientation === 'vertical') && !sourceClasses?.includes('qti-orientation-')) {
      container.classList.add(`qti-orientation-${orientation}`);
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
    // The QTI choices, which hold core's credit stamps
    const choiceHolders = new Map<string, Element>();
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
      choiceHolders.set(choiceIdentifier, choiceElement);
      inputElements.push(input);
      choicesContainer.appendChild(box);
    }

    // Stacking (qti-choices-stacking-N, N = 2-5): up to N columns, fewer
    // where they don't fit, in "Z" order, or "reverse N" for vertical
    // stacking (see applyChoiceLayout). Stacking is horizontal unless the
    // orientation is vertical (shared vocabulary §1.2.1.5: "In the absence of
    // an orientation class (horizontal or vertical), stacking is implicitly
    // horizontal").
    const columns = Number(sourceClasses?.match(/\bqti-choices-stacking-([1-5])\b/)?.[1] ?? 1);
    if (columns > 1) {
      applyChoiceLayout({
        container,
        group: choicesContainer,
        styleManager: context.styleManager,
        stacking: { columns, order: container.classList.contains('qti-orientation-vertical') ? 'col' : 'row' },
        count: inputElements.length,
      });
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
        context.ids.id('constraint', responseIdentifier),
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

    // Draw the correct answer: a choice in the key gets its mark, first in
    // its content, beside the choice's text: the only change to the choice's
    // markup once answers are shown. The mark is outside the input's name
    // (the text alone names it) and describes the input, which stays
    // focusable. It's read first and drawn last, at the box's bottom corner.
    if (correctResponse) {
      container.classList.add('cutie-choice-interaction--answers-shown');
      // The choices core shows as missing, on the interaction
      const keyAnswer = keyAnswerOf(element);
      inputElements.forEach((input, index) => {
        const box = input.closest<HTMLElement>('.cutie-simple-choice');
        const content = box?.querySelector(':scope > .cutie-simple-choice-content');
        if (!box || !content) return;

        const mark = markAnswer({
          host: box,
          describes: input,
          facts: optionAnswerFacts(input.value, input.checked, correctResponse, choiceHolders.get(input.value), keyAnswer),
          placement: 'block',
          ids: context.ids,
          idParts: answerMarkParts(responseIdentifier, index),
        });
        if (mark) content.prepend(mark);
      });
    }

    // While the response is final, the inputs are read-only rather than disabled
    const readOnlySet = readOnlyInputs(inputElements);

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
    let unavailable: (input: HTMLInputElement) => boolean = () => false;
    const reason = document.createElement('span');
    if (!isSingleSelect && maxChoices > 0) {
      reason.id = context.ids.id('choice-max-reason', responseIdentifier);
      reason.hidden = true;
      reason.textContent = maxSelectionsMessage ?? 'The maximum number of choices has been selected.';
      container.appendChild(reason);

      unavailable = capSelections(inputElements, maxChoices, reason, constraint, context, () => syncAvailability());
    }

    // aria-disabled has one writer: an input is aria-disabled while it's read
    // only (see readOnlyInputs) or, otherwise, refused by max-choices, then
    // described by the reason. Call whenever either may change.
    const syncAvailability = () => {
      for (const input of inputElements) {
        const readOnly = isReadOnly(input);
        const refused = !readOnly && unavailable(input);
        if (readOnly || refused) {
          input.setAttribute('aria-disabled', 'true');
        } else {
          input.removeAttribute('aria-disabled');
        }
        if (refused) {
          addAriaDescribedBy(input, reason.id);
        } else if (reason.id) {
          removeAriaDescribedBy(input, reason.id);
        }
      }
    };
    syncAvailability();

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
        readOnlySet.set(readOnly);
        syncAvailability();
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
    gap: ${CHOICE_GAP_EM}em;
  }

  .cutie-choice-interaction.qti-orientation-horizontal .cutie-simple-choice-group {
    flex-direction: row;
    flex-wrap: wrap;
  }

  /* Stacked choices (qti-choices-stacking-N): a grid, styled by applyChoiceLayout */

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
   * same in every state: an optional choice label (the prefix), the input, the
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
    grid-template-areas: "prefix control text";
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

  /*
   * The choice's authored explanation (a feedback block in the choice text,
   * where the author put it): under the text, as body text, 1em below it.
   * Its own first and last block margins are reset (as the text's are), and
   * the text before it gives up its bottom margin, so the gap is 1em whatever
   * either is written as.
   */
  .cutie-choice-interaction .cutie-simple-choice-text > :is(.cutie-feedback-block, qti-feedback-block) {
    margin-top: 1em;
    font-weight: 400;
  }

  .cutie-choice-interaction .cutie-simple-choice-text > :has(+ :is(.cutie-feedback-block, qti-feedback-block)) {
    margin-bottom: 0;
  }

  .cutie-choice-interaction .cutie-simple-choice-text > :is(.cutie-feedback-block, qti-feedback-block) > :first-child {
    margin-top: 0;
  }

  .cutie-choice-interaction .cutie-simple-choice-text > :is(.cutie-feedback-block, qti-feedback-block) > :last-child {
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

  /*
   * Block content (e.g. <p>) lines up with the input like bare text does. Not
   * an explanation: after bare text it's the first element, but not first
   * in the text, and keeps its gap
   */
  .cutie-choice-interaction .cutie-simple-choice-text > :first-child:not(.cutie-feedback-block, qti-feedback-block) {
    margin-top: 0;
  }

  .cutie-choice-interaction .cutie-simple-choice-text > :last-child {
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
   * A chosen or missed choice gets its mark, in its own box after its text
   * (see markAnswer): the only change to the markup. Three signals, each one
   * shape (see correctAnswerDisplay.ts):
   * - Chosen: the checked input and the primary border, as while answering.
   * - Graded: a chosen choice's grade ("✓ Correct", "◐ Partially correct",
   *   "✕ Incorrect") at the bottom of the box, at its inline end.
   * - In the answer key: "Correct answer" in the same place on a missed one
   *   (in the key, not chosen), which keeps its 2px grey border.
   * An option with neither (not chosen, not in the key)
   * steps back: its border turns a lighter grey (the border color mixed
   * halfway into the background, so it follows a theme, light or dark), at
   * the same width, so nothing moves. Read only, it is an inactive control
   * (no 3:1 needed); forced colors draw it in their own border color.
   */
  .cutie-choice-interaction--answers-shown .cutie-simple-choice:not([data-cutie-answer]) {
    border-color: color-mix(in srgb, var(--cutie-border) 50%, var(--cutie-bg));
  }

  /*
   * The mark (a grade, or "Correct answer"), at the option text's size: first in the choice's
   * content, so it's read first, but drawn last, at the bottom of the box at
   * its inline end, after the text and any explanation. The content fills the
   * box's height, so in a grid row (stretched to its tallest box) every label
   * sits in its box's bottom corner, and the option texts of a row still line
   * up on their first line. The same in every layout.
   */
  .cutie-choice-interaction .cutie-simple-choice > .cutie-simple-choice-content:has(> .cutie-answer-mark--block) {
    align-self: stretch;
    display: flex;
    flex-direction: column;
  }

  .cutie-choice-interaction .cutie-simple-choice-content > .cutie-answer-mark--block {
    order: 1;
    align-self: flex-end;
    margin-block-start: auto;
    padding-block-start: 0.5em;
    text-align: end;
  }

  .cutie-choice-interaction .cutie-simple-choice-group--stacked .cutie-answer-mark--block .cutie-answer-tag {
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
