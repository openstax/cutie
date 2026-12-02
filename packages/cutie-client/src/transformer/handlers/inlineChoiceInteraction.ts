/* spell-checker: ignore bqti textbox */
import { createMissingAttributeError } from '../../errors/errorDisplay.js';
import {
  type ConstraintMessage,
  createInlineRequiredIndicator,
  wrapInlineRequired,
} from '../../errors/validationDisplay.js';
import { announce } from '../../utils/liveRegion.js';
import { registry } from '../registry.js';
import type { ElementHandler, InteractionState, ResponseAccessorOptions, TransformContext } from '../types.js';
import { parseInputWidth } from '../vocabUtils.js';
import {
  isAccepted,
  isAloneInCell,
  markInlineAnswer,
  placeInText,
  readCorrectResponse,
} from './evaluation/index.js';
import { getDefaultValue } from './responseUtils.js';

/**
 * Handler for qti-inline-choice-interaction elements.
 * Renders an inline dropdown/select for filling gaps in text passages.
 *
 * QTI Spec: https://www.imsglobal.org/spec/qti/v3p0/impl#h.qtiinlinechoiceinteraction
 *
 * Requirements (Basic level certification):
 * - MUST support response-identifier attribute (required)
 * - MUST provide inline select/dropdown with choices
 * - MUST maintain inline flow within surrounding content
 * - MUST capture selected choice identifier and emit response events
 * - MAY support shuffle attribute to randomize choice order
 * - MAY support fixed attribute on choices to prevent shuffling
 */
class InlineChoiceInteractionHandler implements ElementHandler {
  canHandle(element: Element): boolean {
    return element.tagName.toLowerCase() === 'qti-inline-choice-interaction';
  }

  transform(element: Element, context: TransformContext): DocumentFragment {
    const fragment = document.createDocumentFragment();

    // Register styles once
    if (
      context.styleManager &&
      !context.styleManager.hasStyle('cutie-inline-choice-interaction')
    ) {
      context.styleManager.addStyle(
        'cutie-inline-choice-interaction',
        INLINE_CHOICE_INTERACTION_STYLES
      );
    }

    // Extract required response-identifier attribute
    const responseIdentifier = element.getAttribute('response-identifier');
    if (!responseIdentifier) {
      console.error(
        'qti-inline-choice-interaction missing required response-identifier attribute'
      );
      fragment.appendChild(
        createMissingAttributeError(
          'qti-inline-choice-interaction',
          'response-identifier'
        )
      );
      return fragment;
    }

    // Create select element
    const select = document.createElement('select');
    select.className = 'cutie-inline-choice-interaction';
    select.id = `select-${responseIdentifier}`;
    select.dataset.responseIdentifier = responseIdentifier;

    const inputWidth = parseInputWidth(element);
    if (inputWidth !== null) {
      select.style.width = `${inputWidth + 4}ch`;
      select.style.minWidth = '0';
    }

    // Collect choices from qti-inline-choice children
    const choiceElements = Array.from(element.children).filter(
      (child) => child.tagName.toLowerCase() === 'qti-inline-choice'
    );

    // Add placeholder option for initial unselected state
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = element.getAttribute('data-prompt') ?? 'Select\u2026';
    placeholder.disabled = true;
    placeholder.selected = true;
    placeholder.hidden = true;
    select.appendChild(placeholder);

    // Create option elements from pre-shuffled choices (order comes from server via renderTemplate)
    for (const choiceElement of choiceElements) {
      const identifier = choiceElement.getAttribute('identifier');
      if (!identifier) {
        console.warn('qti-inline-choice missing identifier attribute, skipping');
        continue;
      }

      const option = document.createElement('option');
      option.value = identifier;
      option.textContent = choiceElement.textContent ?? '';
      select.appendChild(option);
    }

    // Initialize with default value from response declaration if present
    const defaultValue = getDefaultValue(element.ownerDocument, responseIdentifier);
    if (defaultValue !== null && typeof defaultValue === 'string') {
      select.value = defaultValue;
    }

    // Once the response is final, the select gives way to a read-only value
    // box: the learner's choice as text, which wraps like text so it's never
    // cut off, and stays focusable, so it's described by its hint and mark
    // (a disabled select can't take focus, and can't wrap). It takes the
    // select's context label (see contextLabels, data-cutie-value-box).
    const valueBox = document.createElement('span');
    valueBox.className = 'cutie-inline-choice-value';
    valueBox.id = `${select.id}-value`;
    valueBox.setAttribute('role', 'textbox');
    valueBox.setAttribute('aria-readonly', 'true');
    valueBox.setAttribute('data-cutie-not-label', '');
    valueBox.tabIndex = 0;
    valueBox.hidden = true;
    select.setAttribute('data-cutie-value-box', valueBox.id);
    const showValue = () => {
      valueBox.textContent = select.value ? select.selectedOptions[0]?.textContent ?? '' : '';
    };
    showValue();

    // Determine if constrained: required="true" or min-choices >= 1
    const requiredAttr = element.getAttribute('required');
    const minChoices = parseInt(element.getAttribute('min-choices') ?? '0', 10) || 0;
    const isConstrained = requiredAttr === 'true' || minChoices >= 1;

    // Add inline indicator if constrained
    let indicator: ConstraintMessage | undefined;
    const customMessage = element.getAttribute('data-min-selections-message');
    const requiredMessage = customMessage ?? 'Selection required';
    if (isConstrained) {
      select.setAttribute('aria-required', 'true');

      const constraintId = `constraint-${responseIdentifier}`;
      indicator = createInlineRequiredIndicator(
        constraintId,
        requiredMessage,
        context.styleManager,
      );
      select.setAttribute('aria-describedby', constraintId);
      valueBox.setAttribute('aria-required', 'true');
      valueBox.setAttribute('aria-describedby', constraintId);
    }

    // The correct answer of a finished attempt, in the text right after the
    // value box (see markInlineAnswer), by the choices' displayed text
    const correctResponse = readCorrectResponse(element, responseIdentifier, context.styleManager);
    const answerMark = correctResponse
      ? markInlineAnswer(valueBox, `correct-answer-${responseIdentifier}`, {
        answered: select.value !== '',
        matches: correctResponse.includes(select.value),
        accepted: isAccepted(element),
        placement: isAloneInCell(element) ? 'cell' : 'inText',
        correctValues: correctResponse
          .map((id) => Array.from(select.options).find((option) => option.value === id)?.textContent ?? id),
      })
      : null;

    // Register response accessor with itemState if available
    if (context.itemState) {
      const responseAccessor = (options?: ResponseAccessorOptions) => {
        const value = select.value;
        const isValid = !isConstrained || value !== '';

        if (options?.silent) {
          return { value: value === '' ? null : value, valid: isValid };
        }

        if (!isValid) {
          select.setAttribute('aria-invalid', 'true');
          indicator?.setError(true);
          announce(context, requiredMessage, 'assertive');
          return { value: null, valid: false };
        }

        select.removeAttribute('aria-invalid');
        indicator?.setError(false);
        return { value: value === '' ? null : value, valid: true };
      };

      context.itemState.registerResponse(responseIdentifier, responseAccessor);

      // Clear validation errors when user interaction makes the state valid
      select.addEventListener('change', () => {
        if (!isConstrained || select.value !== '') {
          select.removeAttribute('aria-invalid');
          indicator?.setError(false);
        }
        context.itemState?.notifyResponseChange();
      });

      // Observe interaction enabled state: the select while answering
      // (disabled while a submission is pending), the value box once final
      const observer = (state: { interactionState: InteractionState }) => {
        const readOnly = state.interactionState === 'readonly';
        select.disabled = state.interactionState !== 'enabled';
        select.hidden = readOnly;
        valueBox.hidden = !readOnly;
        showValue();
      };

      context.itemState.addObserver(observer);
      observer({ interactionState: context.itemState.interactionState });
    }

    const placed = wrapInlineRequired(select, indicator);
    fragment.appendChild(placed);
    if (answerMark) placeInText(placed, answerMark, { anchor: true });
    select.after(valueBox);

    return fragment;
  }
}

const INLINE_CHOICE_INTERACTION_STYLES = `
  /*
   * Short enough to leave room between controls on adjacent lines (see
   * --cutie-inline-control-line-height)
   */
  .cutie-inline-choice-interaction {
    display: inline-block;
    margin: 0 0.25em;
    padding: 0.125em 0.5em;
    line-height: 1.3;
    border: 1px solid var(--cutie-border);
    border-radius: 3px;
    font-size: inherit;
    font-family: inherit;
    vertical-align: baseline;
    background-color: var(--cutie-bg);
    cursor: pointer;
    min-width: 8ch;
  }

  .cutie-inline-choice-interaction:focus {
    outline: var(--cutie-focus-ring);
    outline-offset: var(--cutie-focus-ring-offset);
  }

  .cutie-inline-choice-interaction:focus:not(:disabled) {
    border-color: var(--cutie-primary);
  }

  .cutie-inline-choice-interaction[hidden],
  .cutie-inline-choice-value[hidden] {
    display: none;
  }

  /*
   * The read-only value box: the select as the learner left it (its box,
   * its white fill, the chosen text and its chevron, drawn with borders so
   * it follows the theme and forced colors). Unlike a select, it wraps: a
   * short value moves to the next line whole, a long one wraps inside it,
   * never cut off.
   */
  .cutie-inline-choice-value {
    position: relative;
    display: inline-block;
    box-sizing: border-box;
    max-width: 100%;
    /* The select's own margins, so the sentence around it doesn't tighten on finishing */
    margin: 0 0.25em;
    padding: 0.125em 1.75em 0.125em 0.5em;
    border: 1px solid var(--cutie-border);
    border-radius: 3px;
    background-color: var(--cutie-bg);
    color: var(--cutie-text);
    line-height: 1.4;
    white-space: normal;
    vertical-align: baseline;
  }

  .cutie-inline-choice-value::after {
    content: '';
    position: absolute;
    inset-inline-end: 0.65em;
    /* Centered on the first line (its padding, then half its 1.4 line), as a select's chevron on a wrapped value */
    top: calc(0.125em + 0.7em - 0.3em);
    width: 0.35em;
    height: 0.35em;
    border-inline-end: 1.5px solid var(--cutie-text);
    border-block-end: 1.5px solid var(--cutie-text);
    transform: rotate(45deg);
    pointer-events: none;
  }

  .cutie-inline-choice-value:empty::before {
    content: '\\00a0\\00a0\\00a0\\00a0\\00a0\\00a0';
  }

  .cutie-inline-choice-value:focus-visible {
    outline: var(--cutie-focus-ring);
    outline-offset: var(--cutie-focus-ring-offset);
  }

  .cutie-inline-choice-interaction[aria-invalid="true"] {
    border-color: var(--cutie-feedback-incorrect);
  }

  .cutie-inline-choice-interaction[aria-invalid="true"]:focus {
    outline-color: var(--cutie-feedback-incorrect);
  }

  .cutie-inline-choice-interaction[aria-invalid="true"]:focus:not(:disabled) {
    border-color: var(--cutie-feedback-incorrect);
  }

  /* While a submission is pending (read only, the value box takes its place) */
  .cutie-inline-choice-interaction:disabled {
    background-color: var(--cutie-bg-alt);
    cursor: not-allowed;
    opacity: 0.6;
  }
`;

// Register with priority 50 (before unsupported catch-all at 500)
registry.register(
  'inline-choice-interaction',
  new InlineChoiceInteractionHandler(),
  50
);
