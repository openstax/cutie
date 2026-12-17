import { createMissingAttributeError } from '../../errors/errorDisplay.js';
import {
  type ConstraintMessage,
  createInlineRequiredIndicator,
  wrapInlineRequired,
} from '../../errors/validationDisplay.js';
import { announce } from '../../utils/liveRegion.js';
import { matchesPatternMask } from '../../utils/patternMask.js';
import { registry } from '../registry.js';
import type { ElementHandler, InteractionState, ResponseAccessorOptions, TransformContext } from '../types.js';
import { parseInputWidth } from '../vocabUtils.js';
import {
  combineInText,
  gradeOf,
  markInlineAnswer,
  readCorrectResponse,
} from './evaluation/index.js';
import { createInlineValueBox } from './inlineValueBox.js';
import { getDefaultValue, numberConstraint, typedFieldResponse } from './responseUtils.js';

/**
 * Handler for qti-text-entry-interaction elements.
 * Renders an inline text input for single-line text entry within surrounding content.
 *
 * QTI Spec: https://www.imsglobal.org/spec/qti/v3p0/impl#h.qtitextentryinteraction
 *
 * Requirements (Basic level certification):
 * - MUST support response-identifier attribute (required)
 * - MUST provide single-line inline text input
 * - MUST maintain inline flow within surrounding content
 * - MUST capture text entered by user and emit response events
 * - MUST allow candidate to review their input in context
 * - MAY ignore sizing hints like expected-length (optional)
 * - MAY ignore validation attributes like pattern-mask (optional)
 */
class TextEntryInteractionHandler implements ElementHandler {
  canHandle(element: Element): boolean {
    return element.tagName.toLowerCase() === 'qti-text-entry-interaction';
  }

  transform(element: Element, context: TransformContext): DocumentFragment {
    const fragment = document.createDocumentFragment();

    // Register styles once
    if (context.styleManager && !context.styleManager.hasStyle('cutie-text-entry-interaction')) {
      context.styleManager.addStyle('cutie-text-entry-interaction', TEXT_ENTRY_INTERACTION_STYLES);
    }

    // Extract required response-identifier attribute
    const responseIdentifier = element.getAttribute('response-identifier');
    if (!responseIdentifier) {
      console.error(
        'qti-text-entry-interaction missing required response-identifier attribute'
      );
      fragment.appendChild(
        createMissingAttributeError('qti-text-entry-interaction', 'response-identifier')
      );
      return fragment;
    }

    // What a numeric response has to be, if it is one
    const numberFormat = numberConstraint(element.ownerDocument, responseIdentifier);

    // Create inline text input element
    const input = document.createElement('input');

    if (numberFormat) {
      input.type = 'number';
      input.step = numberFormat.baseType === 'integer' ? '1' : 'any';
    } else {
      input.type = 'text';
    }
    input.className = 'cutie-text-entry-interaction';
    input.id = context.ids.id('input', responseIdentifier);

    // Set placeholder text if provided
    const placeholderText = element.getAttribute('placeholder-text');
    if (placeholderText) {
      input.placeholder = placeholderText;
    }

    // Set data attribute for identification
    input.dataset.responseIdentifier = responseIdentifier;

    // Width precedence: qti-input-width-N > expected-length > default 10ch
    const inputWidth = parseInputWidth(element);
    if (inputWidth !== null) {
      input.style.setProperty('--cutie-input-width', `${inputWidth + 2}ch`);
    } else {
      const expectedLength = element.getAttribute('expected-length');
      if (expectedLength) {
        const length = parseInt(expectedLength, 10);
        if (!isNaN(length) && length > 0) {
          input.style.setProperty('--cutie-input-width', `${length + 2}ch`);
        }
      } else {
        input.style.setProperty('--cutie-input-width', '10ch');
      }
    }

    // Initialize with default value from response declaration if present
    const defaultValue = getDefaultValue(element.ownerDocument, responseIdentifier);
    if (defaultValue !== null && typeof defaultValue === 'string') {
      input.value = defaultValue;
    }

    // Read pattern-mask constraint
    const patternMask = element.getAttribute('pattern-mask');
    const patternMessage = element.getAttribute('data-patternmask-message') ?? 'Required format';
    const hasPattern = patternMask !== null;

    // A pattern-mask has an inline indicator from the start. A number's shows
    // only while the entry isn't one: the input itself says it takes a number.
    const hint = hasPattern ? patternMessage : numberFormat?.text;
    let indicator: ConstraintMessage | undefined;
    const constraintId = context.ids.id('constraint', responseIdentifier);
    if (hint !== undefined) {
      indicator = createInlineRequiredIndicator(constraintId, hint, context.styleManager);
      indicator.element.hidden = !hasPattern;
      input.setAttribute('aria-describedby', constraintId);
    }

    // Once the response is final, the input gives way to a read-only value
    // box, as a drop-down does (see createInlineValueBox)
    const valueBox = createInlineValueBox(input, context.ids.id('input', responseIdentifier, 'value'), 'textbox', context.styleManager);
    if (hasPattern) valueBox.setAttribute('aria-describedby', constraintId);
    const showValue = () => {
      valueBox.textContent = input.value.trim();
    };
    showValue();

    // The correct answer of a finished attempt, in one box with the value
    // box (see markInlineAnswer, combineInText): the learner's value as
    // core grades it (see gradeOf: the client never
    // compares text), or else the correct value
    const correctResponse = readCorrectResponse(element, responseIdentifier, context.styleManager);
    const answerMark = correctResponse
      ? markInlineAnswer(valueBox, context.ids, ['correct-answer', responseIdentifier], {
        answered: input.value.trim() !== '',
        grade: gradeOf(element),
        correctValues: correctResponse,
      })
      : null;

    // Register response accessor with itemState if available
    if (context.itemState) {
      // The message for the first constraint the entry breaks, or null. The
      // value is submitted trimmed, so it is checked trimmed. A number input
      // gives no value for text it can't read, so that isn't a blank entry.
      const findViolation = (): string | null => {
        const text = input.value.trim();
        if (numberFormat && (input.validity.badInput || !numberFormat.isMet(text))) return numberFormat.text;
        const submitted = numberFormat?.submittedText(text) ?? text;
        if (patternMask !== null && !matchesPatternMask(patternMask, submitted)) return patternMessage;
        return null;
      };

      // Check the constraints and decorate the input's error state.
      const validate = (): string | null => {
        const violation = findViolation();
        if (violation === null) {
          input.removeAttribute('aria-invalid');
        } else {
          input.setAttribute('aria-invalid', 'true');
        }
        if (indicator && hint !== undefined) {
          indicator.setText(violation ?? hint);
          indicator.setError(violation !== null);
          indicator.element.hidden = violation === null && !hasPattern;
        }
        return violation;
      };

      const responseAccessor = (options?: ResponseAccessorOptions) => {
        const text = input.value.trim();
        const value = typedFieldResponse(element.ownerDocument, responseIdentifier, text);
        if (options?.silent) return { value, valid: findViolation() === null };

        const violation = validate();
        if (violation !== null) announce(context, violation, 'assertive');
        return { value, valid: violation === null };
      };

      context.itemState.registerResponse(responseIdentifier, responseAccessor);

      input.addEventListener('input', () => {
        // Clear the error in real time once the field is already in an error state.
        if (input.hasAttribute('aria-invalid')) validate();
        context.itemState?.notifyResponseChange();
      });

      // Observe interaction enabled state: the input while answering
      // (disabled while a submission is pending), the value box once final
      const observer = (state: { interactionState: InteractionState }) => {
        const readOnly = state.interactionState === 'readonly';
        input.disabled = state.interactionState === 'disabled';
        input.readOnly = readOnly;
        input.hidden = readOnly;
        valueBox.hidden = !readOnly;
        showValue();
      };

      context.itemState.addObserver(observer);

      // Set initial state
      observer({ interactionState: context.itemState.interactionState });
    }

    const placed = wrapInlineRequired(input, indicator);
    fragment.appendChild(placed);
    input.after(valueBox);
    if (answerMark) combineInText(valueBox, answerMark);

    return fragment;
  }
}

const TEXT_ENTRY_INTERACTION_STYLES = `
  /*
   * Short enough to leave room between controls on adjacent lines (see
   * --cutie-inline-control-line-height)
   */
  .cutie-text-entry-interaction {
    display: inline-block;
    margin: 0 0.25em;
    padding: 0.125em 0.5em;
    line-height: 1.3;
    border: 1px solid var(--cutie-border);
    border-radius: 3px;
    font-size: inherit;
    font-family: inherit;
    vertical-align: baseline;
  }

  .cutie-text-entry-interaction:focus {
    outline: var(--cutie-focus-ring);
    outline-offset: var(--cutie-focus-ring-offset);
  }

  .cutie-text-entry-interaction:focus:not(:read-only) {
    border-color: var(--cutie-primary);
  }

  /* Read only, the value box takes its place (see createInlineValueBox) */
  .cutie-text-entry-interaction[hidden] {
    display: none;
  }

  .cutie-text-entry-interaction[aria-invalid="true"] {
    border-color: var(--cutie-feedback-incorrect);
  }

  .cutie-text-entry-interaction[aria-invalid="true"]:focus {
    outline-color: var(--cutie-feedback-incorrect);
  }

  .cutie-text-entry-interaction[aria-invalid="true"]:focus:not(:read-only) {
    border-color: var(--cutie-feedback-incorrect);
  }

  /* While a submission is pending */
  .cutie-text-entry-interaction:disabled {
    background-color: var(--cutie-bg-alt);
    cursor: not-allowed;
    opacity: 0.6;
  }

  /* Its width from qti-input-width-N, expected-length, or 10ch */
  .cutie-text-entry-interaction {
    width: var(--cutie-input-width, 10ch);
  }

  .cutie-text-entry-interaction:disabled:focus {
    outline: none;
  }
`;

// Register with priority 50 (before unsupported catch-all at 500)
registry.register('text-entry-interaction', new TextEntryInteractionHandler(), 50);
