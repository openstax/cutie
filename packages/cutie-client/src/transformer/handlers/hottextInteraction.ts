/* spell-checker: ignore hottext hottexts radiogroup deselectable */
import {
  createInvalidAttributeError,
  createMissingAttributeError,
} from '../../errors/errorDisplay.js';
import {
  type ConstraintMessage,
  createConstraintMessage,
} from '../../errors/validationDisplay.js';
import { announce } from '../../utils/liveRegion.js';
import { reportResponseChanges } from '../../utils/responseChange.js';
import {
  focusNext,
  focusPrev,
  initializeRovingTabindex,
  updateRovingTabindex,
} from '../../utils/rovingTabindex.js';
import type { IdScope } from '../idScope.js';
import { registry } from '../registry.js';
import type { ElementHandler, InteractionState, ResponseAccessorOptions, TransformContext } from '../types.js';
import {
  answerMarkParts,
  keyAnswerOf,
  markAnswer,
  optionAnswerFacts,
  placeInText,
  readCorrectResponse,
} from './evaluation/index.js';
import { getDefaultValue } from './responseUtils.js';

/**
 * Build constraint text describing the selection requirements.
 * Returns null when no instructional text is needed (e.g., single-select
 * without a minimum).
 */
function buildConstraintText(minChoices: number, maxChoices: number, isSingleSelect: boolean): string | null {
  if (isSingleSelect) {
    return minChoices > 0 ? 'Select an answer.' : null;
  }
  if (minChoices > 0 && minChoices === maxChoices) {
    return `Select ${minChoices} item${minChoices === 1 ? '' : 's'}.`;
  }
  if (minChoices > 0 && maxChoices > 0) {
    return `Select between ${minChoices} and ${maxChoices} items.`;
  }
  if (minChoices > 0) {
    return `Select at least ${minChoices} item${minChoices === 1 ? '' : 's'}.`;
  }
  if (maxChoices > 0) {
    return `Select up to ${maxChoices} item${maxChoices === 1 ? '' : 's'}.`;
  }
  return null;
}

/**
 * Read the cardinality of a response declaration.
 * Mirrors the lookup used by getDefaultValue (queries the owning document for
 * the qti-response-declaration with the given identifier).
 */
function getResponseCardinality(
  doc: Document | null,
  responseIdentifier: string
): string | null {
  if (!doc) return null;
  const responseDeclaration = doc.querySelector(
    `qti-response-declaration[identifier="${responseIdentifier}"]`
  );
  return responseDeclaration?.getAttribute('cardinality') ?? null;
}

/**
 * Mark the hottexts once answers are shown (see markAnswer): each hottext the
 * learner selected or that the key shows as missing gets its state (see
 * optionAnswerFacts), and one in the key its mark right after it.
 * Draws nothing when there is no correct response to mark.
 */
function drawAnswerMarks(
  container: HTMLElement,
  buttons: HTMLElement[],
  correctResponse: string[],
  isSelected: (button: HTMLElement) => boolean,
  responseIdentifier: string,
  ids: IdScope,
  holders: ReadonlyMap<string, Element>,
  keyAnswer: string[] | null
): void {
  if (correctResponse.length === 0) return;

  container.classList.add('cutie-hottext-interaction--answers-shown');
  buttons.forEach((button, index) => {
    const identifier = button.getAttribute('data-hottext-identifier') ?? '';
    const mark = markAnswer({
      host: button,
      facts: optionAnswerFacts(identifier, isSelected(button), correctResponse, holders.get(identifier), keyAnswer),
      placement: 'inText',
      ids,
      idParts: answerMarkParts(responseIdentifier, index),
    });
    if (mark) placeInText(button, mark);
  });
}

/**
 * Handler for qti-hottext elements within a qti-hottext-interaction.
 * Renders each selectable word as an inert inline toggle button. The parent
 * HottextInteractionHandler wires up all behavior after transforming content.
 */
class HottextHandler implements ElementHandler {
  canHandle(element: Element): boolean {
    return element.tagName.toLowerCase() === 'qti-hottext';
  }

  transform(element: Element, context: TransformContext): DocumentFragment {
    const fragment = document.createDocumentFragment();

    if (context.styleManager && !context.styleManager.hasStyle('cutie-hottext')) {
      context.styleManager.addStyle('cutie-hottext', HOTTEXT_STYLES);
    }

    const identifier = element.getAttribute('identifier');
    if (!identifier) {
      console.warn('qti-hottext missing identifier attribute');
      const span = document.createElement('span');
      span.className = 'cutie-hottext cutie-hottext--error';
      span.textContent = '[missing identifier]';
      fragment.appendChild(span);
      return fragment;
    }

    // Render an inert inline toggle. Behavior is attached by the parent
    // interaction handler after it finds the button via querySelectorAll.
    const span = document.createElement('span');
    span.className = 'cutie-hottext';
    span.setAttribute('tabindex',  '0');
    span.setAttribute('role', 'button');
    span.setAttribute('data-hottext-identifier', identifier);
    span.setAttribute('aria-pressed', 'false');

    if (context.transformChildren) {
      span.appendChild(context.transformChildren(element));
    }

    fragment.appendChild(span);
    return fragment;
  }
}

/**
 * Handler for qti-hottext-interaction elements.
 * Renders the surrounding flow content (which contains inline qti-hottext
 * toggles), then wires up selection, min/max enforcement, validation, a
 * response accessor, and an enabled-state observer.
 */
class HottextInteractionHandler implements ElementHandler {
  canHandle(element: Element): boolean {
    return element.tagName.toLowerCase() === 'qti-hottext-interaction';
  }

  transform(element: Element, context: TransformContext): DocumentFragment {
    const fragment = document.createDocumentFragment();

    // Register styles once
    if (context.styleManager && !context.styleManager.hasStyle('cutie-hottext-interaction')) {
      context.styleManager.addStyle('cutie-hottext-interaction', HOTTEXT_INTERACTION_STYLES);
    }

    // Required response-identifier
    const responseIdentifier = element.getAttribute('response-identifier');
    if (!responseIdentifier) {
      fragment.appendChild(
        createMissingAttributeError('qti-hottext-interaction', 'response-identifier')
      );
      return fragment;
    }

    // Single-vs-multi select is determined by the response declaration's
    // cardinality, NOT by max-choices (see class docs).
    const cardinality = getResponseCardinality(element.ownerDocument, responseIdentifier);
    const isSingleSelect = cardinality === 'single';

    // Parse max-choices (default 1 per the QTI v3 HotTextInteractionDType XSD)
    // as a constraint only.
    const maxChoicesAttr = element.getAttribute('max-choices') ?? '1';
    const maxChoices = parseInt(maxChoicesAttr, 10);
    if (isNaN(maxChoices)) {
      fragment.appendChild(
        createInvalidAttributeError('qti-hottext-interaction', 'max-choices', maxChoicesAttr, 'Value must be a number')
      );
      return fragment;
    }

    // Parse optional min-choices attribute
    const minChoicesAttr = element.getAttribute('min-choices');
    const minChoices = minChoicesAttr ? parseInt(minChoicesAttr, 10) : 0;
    if (minChoicesAttr && isNaN(minChoices)) {
      fragment.appendChild(
        createInvalidAttributeError('qti-hottext-interaction', 'min-choices', minChoicesAttr, 'Value must be a number')
      );
      return fragment;
    }

    // Create the interaction container (acts as the accessible group)
    const container = document.createElement('div');
    const sourceClasses = element.getAttribute('class');
    container.className = sourceClasses
      ? `cutie-hottext-interaction ${sourceClasses}`
      : 'cutie-hottext-interaction';
    container.setAttribute('data-response-identifier', responseIdentifier);
    container.setAttribute('role', isSingleSelect ? 'radiogroup' : 'group');
    if (isSingleSelect && minChoices >= 1) {
      container.setAttribute('aria-required', 'true');
    }

    const children = Array.from(element.children);
    const promptElement = children.find(
      (child) => child.tagName.toLowerCase() === 'qti-prompt'
    );

    // Render prompt if present, and label the group with it
    const promptId = context.ids.id('prompt', responseIdentifier);
    if (promptElement && context.transformChildren) {
      const promptDiv = document.createElement('div');
      promptDiv.className = 'cutie-prompt';
      promptDiv.id = promptId;
      promptDiv.appendChild(context.transformChildren(promptElement));
      container.appendChild(promptDiv);
      container.setAttribute('aria-labelledby', promptId);
    } else {
      // No prompt: give the group a fallback accessible name so screen
      // readers announce more than a bare "group" (mirrors gap-match).
      container.setAttribute('aria-label', 'Hottext interaction');
    }

    // Transform the interaction's flow content (everything except the prompt)
    // into a content container. Transforming a clone of the interaction — rather
    // than each child element in isolation — preserves block wrappers like <p>
    // and the whitespace text nodes between them, so multi-paragraph passages
    // render faithfully instead of collapsing into run-together text. This also
    // invokes HottextHandler for each inline qti-hottext element.
    const contentContainer = document.createElement('div');
    contentContainer.className = 'cutie-hottext-content';
    if (context.transformChildren) {
      const contentSource = element.cloneNode(true) as Element;
      for (const child of Array.from(contentSource.children)) {
        if (child.tagName.toLowerCase() === 'qti-prompt') child.remove();
      }
      contentContainer.appendChild(context.transformChildren(contentSource));
    }
    container.appendChild(contentContainer);

    const buttons = Array.from(
      contentContainer.querySelectorAll<HTMLElement>('[data-hottext-identifier]')
    );

    const getIdentifier = (button: HTMLElement): string =>
      button.getAttribute('data-hottext-identifier') ?? '';

    const selAttr = isSingleSelect ? 'aria-checked' : 'aria-pressed';
    const isSelected = (button: HTMLElement): boolean =>
      button.getAttribute(selAttr) === 'true';
    const setSelected = (button: HTMLElement, on: boolean): void => {
      button.setAttribute(selAttr, String(on));
    };
    const selectedCount = (): number => buttons.filter(isSelected).length;

    const getResponse = (): string | string[] | null => {
      const selected = buttons.filter(isSelected).map(getIdentifier);
      if (selected.length === 0) return null;
      return isSingleSelect ? (selected[0] ?? null) : selected;
    };

    const isDisabled = (button: HTMLElement): boolean =>
      button.getAttribute('aria-disabled') === 'true';

    // Convert the toggle buttons into radios for single-select
    const radioMap = new Map<string, HTMLElement>();
    if (isSingleSelect) {
      for (const button of buttons) {
        button.setAttribute('role', 'radio');
        button.setAttribute('aria-checked', 'false');
        button.removeAttribute('aria-pressed');
        radioMap.set(getIdentifier(button), button);
      }
    }

    const selectExclusive = (button: HTMLElement): void => {
      for (const other of buttons) setSelected(other, false);
      setSelected(button, true);
    };

    // The correct response of a finished attempt, when the delivery options show it
    const correctResponse = readCorrectResponse(element, responseIdentifier, context.styleManager);

    // Constraint message
    const minSelectionsMessage = element.getAttribute('data-min-selections-message');
    const maxSelectionsMessage = element.getAttribute('data-max-selections-message');
    let constraint: ConstraintMessage | undefined;
    const hintText = buildConstraintText(minChoices, maxChoices, isSingleSelect);
    if (hintText) {
      constraint = createConstraintMessage(
        context.ids.id('constraint', responseIdentifier),
        hintText,
        context.styleManager,
      );
      container.appendChild(constraint.element);

      const existingDescribedBy = container.getAttribute('aria-describedby');
      container.setAttribute(
        'aria-describedby',
        existingDescribedBy
          ? `${existingDescribedBy} ${constraint.element.id}`
          : constraint.element.id
      );
    }

    // Apply default value(s) from the response declaration if present
    const defaultValue = getDefaultValue(element.ownerDocument, responseIdentifier);
    if (defaultValue !== null) {
      const defaults = Array.isArray(defaultValue) ? defaultValue : [defaultValue];
      for (const button of buttons) {
        if (defaults.includes(getIdentifier(button))) {
          setSelected(button, true);
        }
      }
    }

    // Tab stops while enabled: every toggle, or for single-select the checked
    // radio (else the first). Disabled hottexts have none.
    const restoreTabStops = (): void => {
      if (!isSingleSelect) {
        for (const button of buttons) button.setAttribute('tabindex', '0');
        return;
      }
      const checked = buttons.find(isSelected);
      if (checked) {
        updateRovingTabindex(radioMap, checked);
      } else {
        initializeRovingTabindex(radioMap);
      }
    };
    restoreTabStops();

    // Draw the correct answer: "Correct answer" right after each hottext in
    // the answer key
    if (correctResponse) {
      // The QTI hottexts hold core's credit stamps; the interaction, the
      // hottexts it shows as missing
      const holders = new Map(Array.from(element.getElementsByTagName('qti-hottext'))
        .map((hottext) => [hottext.getAttribute('identifier') ?? '', hottext]));
      drawAnswerMarks(container, buttons, correctResponse, isSelected, responseIdentifier, context.ids, holders, keyAnswerOf(element));
    }

    const checkValidity = (): boolean => {
      const count = selectedCount();
      return (minChoices <= 0 || count >= minChoices) &&
             (maxChoices <= 0 || isSingleSelect || count <= maxChoices);
    };

    const clearErrors = () => {
      container.removeAttribute('aria-invalid');
      constraint?.setError(false);
      if (hintText) constraint?.setText(hintText);
    };

    const showErrors = () => {
      container.setAttribute('aria-invalid', 'true');
      constraint?.setError(true);

      const count = selectedCount();
      if (!isSingleSelect && maxChoices > 0 && count > maxChoices) {
        const msg = maxSelectionsMessage ?? hintText;
        if (msg) constraint?.setText(msg);
      } else if (minChoices > 0 && count < minChoices) {
        const msg = minSelectionsMessage ?? hintText;
        if (msg) constraint?.setText(msg);
      }
    };

    const activate = (button: HTMLElement): void => {
      if (isDisabled(button)) return;

      if (isSingleSelect) {
        // Radio semantics: activating selects and clears siblings.
        selectExclusive(button);
        updateRovingTabindex(radioMap, button);
      } else if (isSelected(button)) {
        setSelected(button, false);
      } else {
        if (maxChoices > 0 && selectedCount() >= maxChoices) {
          // The selection is refused, so the response stands
          const msg = maxSelectionsMessage ?? hintText;
          if (msg) announce(context, msg, 'assertive');
          return;
        }
        setSelected(button, true);
      }

      if (checkValidity()) clearErrors();
    };

    // Learner gestures report the response changes they make to the item state
    const reported = <E extends Event>(listener: (event: E) => void) =>
      reportResponseChanges(context, getResponse, listener);

    // Read only (the response is final), arrow keys still move focus through a
    // single-select group, so every hottext can be reviewed, but select nothing;
    // aria-disabled alone can't tell that from disabled
    let readOnly = false;

    for (const button of buttons) {
      button.addEventListener('click', reported(() => activate(button)));

      button.addEventListener('keydown', reported((event: KeyboardEvent) => {
        if (isDisabled(button) && !readOnly) return;

        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          activate(button);
          return;
        }

        if (!isSingleSelect) return;

        const isNext = event.key === 'ArrowDown' || event.key === 'ArrowRight';
        const isPrev = event.key === 'ArrowUp' || event.key === 'ArrowLeft';
        if (!isNext && !isPrev) return;

        event.preventDefault();
        const id = getIdentifier(button);
        const moved = isNext
          ? focusNext(radioMap, id)
          : focusPrev(radioMap, id);
        if (moved && !readOnly) {
          selectExclusive(moved);
          if (checkValidity()) clearErrors();
        }
      }));
    }

    // Read only, arrowing moves the roving tab stop without selecting, so when
    // focus leaves the group the tab stop goes back to the learner's
    // selection: Tab enters a radio group at its checked radio (APG)
    if (isSingleSelect) {
      container.addEventListener('focusout', (event) => {
        if (!readOnly) return;
        // The window lost focus (Alt-Tab mid-review): focus comes back where it was
        if (!document.hasFocus()) return;
        if (buttons.some((button) => button === event.relatedTarget)) return;
        restoreTabStops();
      });
    }

    // Register response accessor with itemState
    if (context.itemState) {
      const accessor = (options?: ResponseAccessorOptions) => {
        const value = getResponse();
        const valid = checkValidity();
        if (!options?.silent) {
          if (valid) { clearErrors(); } else { showErrors(); }
        }
        return { value, valid };
      };

      context.itemState.registerResponse(responseIdentifier, accessor);

      // Observe interaction enabled state changes
      // Read only (the response is final), the hottexts keep their tab stops,
      // aria-disabled, so the learner can review them from the keyboard
      const updateInteractionState = (state: { interactionState: InteractionState }) => {
        const isEnabled = state.interactionState === 'enabled';
        readOnly = state.interactionState === 'readonly';
        for (const button of buttons) {
          if (isEnabled) {
            button.removeAttribute('aria-disabled');
          } else {
            button.setAttribute('aria-disabled', 'true');
            if (!readOnly) button.setAttribute('tabindex', '-1');
          }
        }
        if (isEnabled || readOnly) restoreTabStops();
      };

      context.itemState.addObserver(updateInteractionState);

      // Set initial state
      updateInteractionState({ interactionState: context.itemState.interactionState });
    }

    fragment.appendChild(container);
    return fragment;
  }
}

// Register HottextHandler (priority 45) so it is checked before the interaction
// handler; HottextInteractionHandler (priority 50) matches the wrapper element.
registry.register('hottext', new HottextHandler(), 45);
registry.register('hottext-interaction', new HottextInteractionHandler(), 50);

/**
 * CSS styles for inline hottext toggle words.
 *
 * Every visual state is carried by shape, not color, so a theme that remaps
 * the colors (e.g. forced colors) keeps every meaning. A hottext has one
 * line under it, in every state: dotted while selectable, thick and solid
 * (primary) when selected. Once the response is final nothing changes but
 * the cursor: the dotted line still shows where each hottext starts and
 * ends, so "Correct answer", inserted right after a hottext in the answer
 * key, labels a span the learner can see (and reflows the passage there).
 */
const HOTTEXT_STYLES = `
  .cutie-hottext {
    display: inline;
    padding: 1px 0;
    margin: 0;
    border: none;
    border-radius: 2px;
    -webkit-box-decoration-break: clone;
    box-decoration-break: clone;
    background-color: transparent;
    color: inherit;
    font: inherit;
    line-height: inherit;
    text-align: inherit;
    text-decoration: none;
    text-decoration-skip-ink: none;
    text-underline-offset: 0.15em;
    cursor: pointer;
  }

  .cutie-hottext-interaction .cutie-hottext {
    text-decoration: underline dotted;
    text-decoration-thickness: 1px;
  }

  .cutie-hottext-interaction
    .cutie-hottext:not([aria-pressed="true"]):not([aria-checked="true"]):not([aria-disabled="true"]):hover {
    text-decoration-thickness: 2px;
  }

  .cutie-hottext-interaction .cutie-hottext[aria-pressed="true"],
  .cutie-hottext-interaction .cutie-hottext[aria-checked="true"] {
    text-decoration-line: underline;
    text-decoration-style: solid;
    text-decoration-thickness: 3px;
    text-decoration-color: var(--cutie-primary);
    text-underline-offset: 0.2em;
  }

  /* A slimmer ring than other controls', so it fits between lines of text */
  .cutie-hottext:focus-visible {
    outline: 2px solid var(--cutie-primary);
    outline-offset: 2px;
  }

  .cutie-hottext[aria-disabled="true"] {
    cursor: default;
  }

  .cutie-hottext--error {
    color: var(--cutie-feedback-incorrect);
    text-decoration: underline wavy;
  }
`;

/**
 * CSS styles for the hottext interaction container, and the answer marks it
 * draws on its hottexts.
 */
const HOTTEXT_INTERACTION_STYLES = `
  .cutie-hottext-interaction {
    margin: 1em 0;
  }

  .cutie-hottext-interaction .cutie-prompt {
    font-weight: 600;
    margin-bottom: 0.75em;
    color: var(--cutie-text);
  }

  /*
   * The label of a passage span (no outline around passage text): set
   * against the span's last word with no space and raised (0.8em), like a footnote
   * reference, which reads as an annotation of what precedes it; the
   * following text starts after a normal space. The no-break lead binds it
   * to that last word, so it never starts a line.
   */
  .cutie-hottext-content .cutie-hottext + .cutie-answer-lead {
    font-size: 0;
  }

  .cutie-hottext-content .cutie-hottext + .cutie-answer-lead + .cutie-answer-mark--in-text {
    margin-inline-start: 0.15em;
    vertical-align: 0.4em;
    line-height: 1;
  }

  .cutie-hottext-content .cutie-hottext + .cutie-answer-lead + .cutie-answer-mark--in-text .cutie-answer-tag {
    font-size: 0.8em;
    line-height: 1;
  }

  /*
   * The label and its phrase light up together: pointing at the label shows
   * its phrase's hover state (a thicker underline), and pointing at or
   * focusing the phrase underlines its label, so the pair reads as one, for
   * the mouse and the keyboard alike. Purely visual; the label stays in
   * reading order and describes its phrase.
   */
  .cutie-hottext-content .cutie-hottext:has(+ .cutie-answer-lead + .cutie-answer-mark--in-text:hover) {
    text-decoration-thickness: 2px;
  }

  .cutie-hottext-content .cutie-hottext:is([aria-pressed="true"], [aria-checked="true"]):has(+ .cutie-answer-lead + .cutie-answer-mark--in-text:hover) {
    text-decoration-thickness: 4px;
  }

  .cutie-hottext-content .cutie-hottext:is(:hover, :focus-visible) + .cutie-answer-lead + .cutie-answer-mark--in-text .cutie-answer-tag,
  .cutie-hottext-content .cutie-answer-mark--in-text:hover .cutie-answer-tag {
    text-decoration: underline 1px;
    text-underline-offset: 0.15em;
  }

  /* In a table cell, as in any other cell, the label goes under the cell's text */
  .cutie-hottext-content :is(td, th) .cutie-hottext + .cutie-answer-lead + .cutie-answer-mark--in-text {
    display: block;
    margin-inline-start: 0;
    vertical-align: baseline;
    line-height: 1.4;
  }

  .cutie-hottext-content :is(td, th) .cutie-hottext + .cutie-answer-lead + .cutie-answer-mark--in-text .cutie-answer-tag {
    font-size: 0.875em;
    line-height: 1.4;
  }

  /* Room for a hottext's underline and, below, its focus ring (see .cutie-hottext) */
  .cutie-hottext-interaction .cutie-hottext-content {
    line-height: 1.75;
  }


  .cutie-hottext-interaction .cutie-hottext-content .cutie-hottext {
    overflow-wrap: break-word;
  }

`;
