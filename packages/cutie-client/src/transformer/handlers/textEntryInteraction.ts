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
  combineInText,
  isAccepted,
  markInlineAnswer,
  readCorrectResponse,
} from './evaluation/index.js';
import { createInlineValueBox } from './inlineValueBox.js';
import { getDefaultValue } from './responseUtils.js';

/**
 * Whether a learner's value is one of the correct response's values as
 * written: numbers by value (so "3.0" is "3"), text exactly once trimmed.
 * Anything else (another case, an alternative a mapping accepts, a value
 * within a tolerance) isn't claimed: the correct value is shown beside it.
 */
function isCorrectValue(value: string, correctResponse: string[], baseType: string | null | undefined): boolean {
  const trimmed = value.trim();
  if (trimmed === '') return false;
  if (baseType === 'integer' || baseType === 'float') {
    const number = Number(trimmed);
    return correctResponse.some((correct) => Number(correct) === number);
  }
  return correctResponse.includes(trimmed);
}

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

    // Find the response declaration to get base-type
    const responseDeclaration = element.ownerDocument?.querySelector(
      `qti-response-declaration[identifier="${responseIdentifier}"]`
    );
    const baseType = responseDeclaration?.getAttribute('base-type');

    // Create inline text input element
    const input = document.createElement('input');

    if (baseType === 'integer' || baseType === 'float') {
      input.type = 'number';
      input.step = baseType === 'integer' ? '1' : 'any';
    } else {
      input.type = 'text';
    }
    input.className = 'cutie-text-entry-interaction';
    input.id = `input-${responseIdentifier}`;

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
    const patternMessage = element.getAttribute('data-patternmask-message');
    const hasConstraint = patternMask !== null;

    // Add inline indicator if pattern-mask is present
    let indicator: ConstraintMessage | undefined;
    if (hasConstraint) {
      const constraintId = `constraint-${responseIdentifier}`;
      indicator = createInlineRequiredIndicator(
        constraintId,
        patternMessage ?? 'Required format',
        context.styleManager,
      );
      input.setAttribute('aria-describedby', constraintId);
    }

    // Once the response is final, the input gives way to a read-only value
    // box, as a drop-down does (see createInlineValueBox)
    const valueBox = createInlineValueBox(input, 'textbox', context.styleManager);
    if (hasConstraint) valueBox.setAttribute('aria-describedby', `constraint-${responseIdentifier}`);
    const showValue = () => {
      valueBox.textContent = input.value.trim();
    };
    showValue();

    // The correct answer of a finished attempt, in one box with the value
    // box (see markInlineAnswer, combineInText): the learner's value as the
    // correct or an accepted answer, or else the correct value
    const correctResponse = readCorrectResponse(element, responseIdentifier, context.styleManager);
    const answerMark = correctResponse
      ? markInlineAnswer(valueBox, `correct-answer-${responseIdentifier}`, {
        answered: input.value.trim() !== '',
        matches: isCorrectValue(input.value, correctResponse, baseType),
        accepted: isAccepted(element),
        correctValues: correctResponse,
      })
      : null;

    // Register response accessor with itemState if available
    if (context.itemState) {
      // Check the pattern-mask constraint and decorate the input's error state.
      const validate = (): boolean => {
        if (!hasConstraint) return true;

        const isValid = new RegExp(patternMask).test(input.value);
        if (isValid) {
          input.removeAttribute('aria-invalid');
        } else {
          input.setAttribute('aria-invalid', 'true');
        }
        indicator?.setError(!isValid);
        return isValid;
      };

      const responseAccessor = (options?: ResponseAccessorOptions) => {
        const value = input.value.trim();

        if (options?.silent) {
          const valid = !hasConstraint || new RegExp(patternMask).test(input.value);
          return { value: value === '' ? null : value, valid };
        }

        if (hasConstraint) {
          const isValid = new RegExp(patternMask).test(input.value);

          if (!isValid) {
            input.setAttribute('aria-invalid', 'true');
            indicator?.setError(true);
            announce(context, patternMessage ?? 'Required format', 'assertive');
            return { value: value === '' ? null : value, valid: false };
          }

          input.removeAttribute('aria-invalid');
          indicator?.setError(false);
        }

        const valid = validate();

        return { value: value === '' ? null : value, valid };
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
