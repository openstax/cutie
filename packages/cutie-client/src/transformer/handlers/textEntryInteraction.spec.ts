import { beforeEach, describe, expect, it } from 'vitest';
import { ItemStateImpl } from '../../state/itemState.js';
import { plainResponses } from '../../testing/plainValues.js';
import { createIdScope } from '../idScope.js';
import { registry } from '../registry.js';
import type { TransformContext } from '../types.js';

// Side-effect import to register the handler
import './textEntryInteraction.js';

function createQtiDocument(interactionHtml: string): Document {
  const html = `
    <html>
      <body>
        <qti-item-body>${interactionHtml}</qti-item-body>
      </body>
    </html>
  `;
  const parser = new DOMParser();
  return parser.parseFromString(html, 'text/html');
}

function transformInteraction(
  doc: Document,
  itemState: ItemStateImpl
): DocumentFragment {
  const interaction = doc.querySelector('qti-text-entry-interaction')!;

  const context: TransformContext = {
    ids: createIdScope('t'),
    itemState,
    transformChildren: (el: Element) => {
      const frag = document.createDocumentFragment();
      for (const child of Array.from(el.childNodes)) {
        frag.appendChild(child.cloneNode(true));
      }
      return frag;
    },
  };

  const handler = registry.getAll().find((r) => r.handler.canHandle(interaction));
  return handler!.handler.transform(interaction, context);
}

describe('textEntryInteraction', () => {
  let itemState: ItemStateImpl;

  beforeEach(() => {
    itemState = new ItemStateImpl();
  });

  describe('missing response-identifier', () => {
    it('renders error element when response-identifier is absent', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction></qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      expect(container.querySelector('input')).toBeNull();
      expect(container.querySelector('.cutie-error-display')).not.toBeNull();
    });
  });

  describe('input type switching', () => {
    it('renders type="number" step="1" for integer base-type', () => {
      const doc = createQtiDocument(`
        <qti-response-declaration identifier="R1" cardinality="single" base-type="integer" />
        <qti-text-entry-interaction response-identifier="R1"></qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const input = container.querySelector('input')!;
      expect(input.type).toBe('number');
      expect(input.step).toBe('1');
    });

    it('renders type="number" step="any" for float base-type', () => {
      const doc = createQtiDocument(`
        <qti-response-declaration identifier="R1" cardinality="single" base-type="float" />
        <qti-text-entry-interaction response-identifier="R1"></qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const input = container.querySelector('input')!;
      expect(input.type).toBe('number');
      expect(input.step).toBe('any');
    });

    it('renders type="text" for string base-type', () => {
      const doc = createQtiDocument(`
        <qti-response-declaration identifier="R1" cardinality="single" base-type="string" />
        <qti-text-entry-interaction response-identifier="R1"></qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const input = container.querySelector('input')!;
      expect(input.type).toBe('text');
    });

    it('renders type="text" when no response declaration exists', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1"></qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const input = container.querySelector('input')!;
      expect(input.type).toBe('text');
    });
  });

  describe('qti-input-width sizing', () => {
    it('sets width from qti-input-width-6 class', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1" class="qti-input-width-6"></qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const input = container.querySelector('input')!;
      expect(input.style.getPropertyValue('--cutie-input-width')).toBe('8ch');
    });

    it('sets width from qti-input-width-72 class', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1" class="qti-input-width-72"></qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const input = container.querySelector('input')!;
      expect(input.style.getPropertyValue('--cutie-input-width')).toBe('74ch');
    });

    it('extracts width class when mixed with other classes', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1" class="foo qti-input-width-15 bar"></qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const input = container.querySelector('input')!;
      expect(input.style.getPropertyValue('--cutie-input-width')).toBe('17ch');
    });

    it('overrides expected-length when both are present', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1" class="qti-input-width-20" expected-length="5"></qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const input = container.querySelector('input')!;
      expect(input.style.getPropertyValue('--cutie-input-width')).toBe('22ch');
    });

    it('falls back to expected-length when no width class', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1" expected-length="5"></qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const input = container.querySelector('input')!;
      expect(input.style.getPropertyValue('--cutie-input-width')).toBe('7ch');
    });

    it('falls back to 10ch when neither width class nor expected-length', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1"></qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const input = container.querySelector('input')!;
      expect(input.style.getPropertyValue('--cutie-input-width')).toBe('10ch');
    });
  });

  describe('expected-length sizing', () => {
    it('sets width based on expected-length attribute', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1" expected-length="5"></qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const input = container.querySelector('input')!;
      expect(input.style.getPropertyValue('--cutie-input-width')).toBe('7ch');
    });

    it('defaults to 10ch when expected-length is absent', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1"></qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const input = container.querySelector('input')!;
      expect(input.style.getPropertyValue('--cutie-input-width')).toBe('10ch');
    });
  });

  describe('default value', () => {
    it('pre-populates input from qti-default-value', () => {
      const doc = createQtiDocument(`
        <qti-response-declaration identifier="R1" cardinality="single" base-type="string">
          <qti-default-value>
            <qti-value>hello</qti-value>
          </qti-default-value>
        </qti-response-declaration>
        <qti-text-entry-interaction response-identifier="R1"></qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const input = container.querySelector('input')!;
      expect(input.value).toBe('hello');
    });
  });

  describe('response accessor', () => {
    it('trims whitespace from response value', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1"></qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const input = container.querySelector('input')!;
      input.value = '  trimmed  ';

      const result = itemState.collectAll();
      expect(plainResponses(result.responses).R1).toBe('trimmed');
    });

    it('returns null for empty string', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1"></qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const input = container.querySelector('input')!;
      input.value = '';

      const result = itemState.collectAll();
      expect(plainResponses(result.responses).R1).toBeNull();
    });

    it('returns null for whitespace-only input', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1"></qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const input = container.querySelector('input')!;
      input.value = '   ';

      const result = itemState.collectAll();
      expect(plainResponses(result.responses).R1).toBeNull();
    });
  });

  describe('disabled state', () => {
    it('disables input when interactions are disabled', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1"></qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const input = container.querySelector('input')!;
      expect(input.disabled).toBe(false);

      itemState.setInteractionState('disabled');
      expect(input.disabled).toBe(true);
    });

    it('re-enables input when interactions are re-enabled', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1"></qti-text-entry-interaction>
      `);

      itemState.setInteractionState('disabled');
      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const input = container.querySelector('input')!;
      expect(input.disabled).toBe(true);

      itemState.setInteractionState('enabled');
      expect(input.disabled).toBe(false);
    });
  });

  describe('placeholder-text', () => {
    it('sets placeholder from placeholder-text attribute', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1" placeholder-text="Enter answer"></qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const input = container.querySelector('input')!;
      expect(input.placeholder).toBe('Enter answer');
    });

    it('has no placeholder when attribute is absent', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1"></qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const input = container.querySelector('input')!;
      expect(input.placeholder).toBe('');
    });
  });

  describe('constraint rendering', () => {
    it('does not render indicator when pattern-mask is absent', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1">
        </qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      expect(container.querySelector('.cutie-required-indicator')).toBeNull();
    });

    it('renders indicator when pattern-mask is present', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1" pattern-mask="\\d+">
        </qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const indicator = container.querySelector('.cutie-required-indicator');
      expect(indicator).not.toBeNull();
      expect(indicator!.textContent).toBe('Required format.');
    });

    it('keeps the input and indicator together in one wrapper', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1" pattern-mask="\\d+">
        </qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const wrapper = container.querySelector('.cutie-inline-required')!;
      expect(wrapper.querySelector('input')).not.toBeNull();
      expect(wrapper.lastElementChild!.classList.contains('cutie-required-indicator')).toBe(true);
    });

    it('does not wrap the input when pattern-mask is absent', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1">
        </qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      expect(container.querySelector('.cutie-inline-required')).toBeNull();
    });

    it('uses custom data-patternmask-message as indicator title', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1" pattern-mask="\\d+" data-patternmask-message="Enter a number">
        </qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const indicator = container.querySelector('.cutie-required-indicator')!;
      expect(indicator.getAttribute('title')).toBe('Enter a number');
    });

    it('uses default "Required format" title when no custom message', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1" pattern-mask="\\d+">
        </qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const indicator = container.querySelector('.cutie-required-indicator')!;
      expect(indicator.getAttribute('title')).toBe('Required format');
    });
  });

  describe('accessor validation', () => {
    it('returns valid:true when no pattern-mask constraint', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1">
        </qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const result = itemState.collectAll();
      expect(result.valid).toBe(true);
    });

    it('returns valid:true when response matches pattern', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1" pattern-mask="\\d+">
        </qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const input = container.querySelector('input')!;
      input.value = '42';

      const result = itemState.collectAll();
      expect(result.valid).toBe(true);
      expect(plainResponses(result.responses)).toEqual({ R1: '42' });
    });

    it('returns valid:false when response does not match pattern', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1" pattern-mask="\\d+">
        </qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const input = container.querySelector('input')!;
      input.value = 'abc';

      const result = itemState.collectAll();
      expect(result.valid).toBe(false);
      expect(result.invalidCount).toBe(1);
    });

    it('returns valid:false when pattern matches only part of the response', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1" pattern-mask="[0-9]+">
        </qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const input = container.querySelector('input')!;
      input.value = 'abc1';

      expect(itemState.collectAll().valid).toBe(false);
    });

    it('checks the pattern against the trimmed response it submits', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1" pattern-mask="[0-9]+">
        </qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const input = container.querySelector('input')!;
      input.value = ' 42 ';

      const result = itemState.collectAll();
      expect(result.valid).toBe(true);
      expect(plainResponses(result.responses)).toEqual({ R1: '42' });
    });

    it('validates empty string against pattern', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1" pattern-mask="\\d+">
        </qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      // Empty string doesn't match ^\\d+$ (requires at least one digit)
      const result = itemState.collectAll();
      expect(result.valid).toBe(false);
    });

    it('validates empty string as valid if pattern allows it', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1" pattern-mask="\\d*">
        </qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      // Empty string matches ^\\d*$ (zero or more digits)
      const result = itemState.collectAll();
      expect(result.valid).toBe(true);
    });

    it('sets aria-invalid on input when invalid', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1" pattern-mask="\\d+">
        </qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const input = container.querySelector('input')!;
      input.value = 'abc';
      itemState.collectAll();

      expect(input.getAttribute('aria-invalid')).toBe('true');
    });

    it('clears error state when input becomes valid', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1" pattern-mask="\\d+">
        </qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const input = container.querySelector('input')!;

      // First: invalid
      input.value = 'abc';
      itemState.collectAll();
      expect(input.getAttribute('aria-invalid')).toBe('true');

      // Second: valid
      input.value = '42';
      const result = itemState.collectAll();
      expect(result.valid).toBe(true);
      expect(input.hasAttribute('aria-invalid')).toBe(false);
    });

    it('shows error state on indicator when invalid', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1" pattern-mask="\\d+">
        </qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const input = container.querySelector('input')!;
      input.value = 'abc';
      itemState.collectAll();

      const indicator = container.querySelector('.cutie-required-indicator')!;
      expect(indicator.classList.contains('cutie-constraint-error')).toBe(true);
    });

    it('clears error state on input once the value becomes valid', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1" pattern-mask="\\d+">
        </qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const input = container.querySelector('input')!;
      const indicator = container.querySelector('.cutie-required-indicator')!;

      // Surface the error via a failed submit
      input.value = 'abc';
      itemState.collectAll();
      expect(input.getAttribute('aria-invalid')).toBe('true');

      // Typing a valid value clears the error without another submit
      input.value = '42';
      input.dispatchEvent(new Event('input'));
      expect(input.hasAttribute('aria-invalid')).toBe(false);
      expect(indicator.classList.contains('cutie-constraint-error')).toBe(false);
    });

    it('does not surface an error on input before the first submit', () => {
      const doc = createQtiDocument(`
        <qti-text-entry-interaction response-identifier="R1" pattern-mask="\\d+">
        </qti-text-entry-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const input = container.querySelector('input')!;

      // Invalid value, but the candidate has not tried to submit yet
      input.value = 'abc';
      input.dispatchEvent(new Event('input'));
      expect(input.hasAttribute('aria-invalid')).toBe(false);
    });
  });
});

describe('textEntryInteraction evaluation', () => {
  let itemState: ItemStateImpl;

  beforeEach(() => {
    itemState = new ItemStateImpl();
  });

  function render(interactionAttrs: string, declaration: string, cardinality = 'single'): HTMLElement {
    const doc = createQtiDocument(`
      <qti-response-declaration identifier="R1" cardinality="${cardinality}" base-type="string">
        ${declaration}
      </qti-response-declaration>
      <p>Answer: <qti-text-entry-interaction response-identifier="R1" ${interactionAttrs}></qti-text-entry-interaction></p>
    `);
    const container = document.createElement('div');
    container.appendChild(transformInteraction(doc, itemState));
    return container;
  }

  /** The read-only value box that takes the input's place once final */
  const boxOf = (container: HTMLElement) => container.querySelector<HTMLElement>('.cutie-inline-value')!;

  /**
   * The mark: in one box with the value box, after it (see combineInText),
   * in the input's place
   */
  const markOf = (container: HTMLElement) => {
    const mark = container.querySelector<HTMLElement>('.cutie-answer-mark')!;
    const combined = mark.closest('.cutie-answer-combined')!;
    expect(combined.contains(boxOf(container))).toBe(true);
    expect(boxOf(container).compareDocumentPosition(mark) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // In the input's place, right after it
    expect(container.querySelector('input')!.compareDocumentPosition(combined) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    return mark;
  };
  const textOf = (mark: Element) => mark.textContent!.replace('⁠', '');
  /** The grade leading the box that holds the value box (see combineInText) */
  const gradeIn = (container: HTMLElement) =>
    container.querySelector('.cutie-answer-combined')!.querySelector(':scope > .cutie-answer-grade');

  it('renders nothing when there is no correct response', () => {
    const container = render('', '<qti-default-value><qti-value>york</qti-value></qti-default-value>');
    expect(container.querySelector('.cutie-answer-mark')).toBeNull();
  });

  it('gives the correct value after the learner\'s value, read in order, when it differs', () => {
    const container = render(
      '',
      `<qti-default-value><qti-value>york</qti-value></qti-default-value>
       <qti-correct-response><qti-value>York</qti-value></qti-correct-response>`,
    );
    const box = boxOf(container);
    const mark = markOf(container);
    // Another case isn't claimed to match on the client: core's key mark decides
    expect(textOf(mark)).toBe('Correct answer: York.');
    expect(box.dataset.cutieAnswer).toBe('yours');
    expect(mark.hasAttribute('aria-hidden')).toBe(false);
    // The value box is focusable, so its mark describes it too
    expect(box.getAttribute('aria-describedby')).toBe(mark.id);
    expect(box.textContent).toBe('york');
    expect(container.querySelector('input')!.value).toBe('york');
  });

  it('leads the box with a correct value\'s icon alone, its words read first, when core grades it correct', () => {
    const container = render(
      'data-cutie-key-match=""',
      `<qti-default-value><qti-value>York</qti-value></qti-default-value>
       <qti-correct-response><qti-value>York</qti-value></qti-correct-response>`,
    );
    const grade = gradeIn(container)!;
    expect(grade.classList.contains('cutie-answer-grade--correct')).toBe(true);
    expect(grade.classList.contains('cutie-answer-grade--icon-only')).toBe(true);
    expect(textOf(container.querySelector('.cutie-answer-combined')!)).toBe('Correct, York');
    // No key value, and no divider
    expect(container.querySelector('.cutie-answer-mark')).toBeNull();
    expect(boxOf(container).dataset.cutieAnswer).toBe('yours-correct');
    expect(boxOf(container).getAttribute('aria-describedby')).toBe(grade.id);
  });

  it('marks a value core grades correct, though the correct response lacks it', () => {
    const container = render(
      'data-cutie-key-match=""',
      `<qti-default-value><qti-value>york</qti-value></qti-default-value>
       <qti-correct-response><qti-value>York</qti-value></qti-correct-response>`,
    );
    expect(gradeIn(container)!.classList.contains('cutie-answer-grade--correct')).toBe(true);
    expect(container.querySelector('.cutie-answer-value')).toBeNull();
    expect(boxOf(container).dataset.cutieAnswer).toBe('yours-correct');
  });

  it('grades a value core grades incorrect or partially correct, then gives the correct value', () => {
    const declaration = `<qti-default-value><qti-value>Leeds</qti-value></qti-default-value>
       <qti-correct-response><qti-value>York</qti-value></qti-correct-response>`;
    const incorrect = render('data-cutie-key-mismatch=""', declaration);
    expect(textOf(incorrect.querySelector('.cutie-answer-combined')!)).toBe('Incorrect, Leeds, Correct answer: York.');
    expect(boxOf(incorrect).dataset.cutieAnswer).toBe('yours-incorrect');
    expect(boxOf(incorrect).getAttribute('aria-describedby'))
      .toBe(`${gradeIn(incorrect)!.id} ${markOf(incorrect).id}`);
    document.body.replaceChildren();
    const partial = render('data-cutie-key-partial=""', declaration);
    expect(textOf(partial.querySelector('.cutie-answer-combined')!)).toBe('Partially correct, Leeds, Correct answer: York.');
  });

  it('compares no values itself: only core\'s stamp grades a value', () => {
    const declaration = `<qti-default-value><qti-value>3.0</qti-value></qti-default-value>
       <qti-correct-response><qti-value>3</qti-value></qti-correct-response>`;
    // Core judges "3.0" as it judges responses (see cutie-core's markKeyGrades)
    expect(gradeIn(render('data-cutie-key-match=""', declaration))!.classList.contains('cutie-answer-grade--correct')).toBe(true);
    // Without its stamp, even a value written exactly as the key's shows the key
    const unstamped = render('', `<qti-default-value><qti-value>3</qti-value></qti-default-value>
       <qti-correct-response><qti-value>3</qti-value></qti-correct-response>`);
    expect(textOf(markOf(unstamped))).toBe('Correct answer: 3.');
  });

  it('gives the correct value for an empty blank', () => {
    const container = render('', '<qti-correct-response><qti-value>York</qti-value></qti-correct-response>');
    expect(textOf(markOf(container))).toBe('Correct answer: York.');
  });

  it('joins alternative correct values with "or"', () => {
    const container = render(
      '',
      '<qti-correct-response><qti-value>a</qti-value><qti-value>b</qti-value></qti-correct-response>',
      'multiple',
    );
    expect(textOf(markOf(container))).toBe('Correct answer: a or b.');
  });

  it('shows a read-only value box in its place once the response is final, its required indicator kept', () => {
    const container = render(
      'pattern-mask=".+" data-patternmask-message="Response required"',
      '<qti-default-value><qti-value>York</qti-value></qti-default-value>',
    );
    const input = container.querySelector('input')!;
    const box = boxOf(container);
    expect(input.getAttribute('aria-describedby')).toBe('t:constraint:R1');
    expect(box.hidden).toBe(true);
    itemState.setInteractionState('readonly');
    expect(input.hidden).toBe(true);
    expect(box.hidden).toBe(false);
    // The learner's value as text, focusable, read only, described by the hint
    expect(box.textContent).toBe('York');
    expect(box.tabIndex).toBe(0);
    expect(box.getAttribute('role')).toBe('textbox');
    expect(box.getAttribute('aria-readonly')).toBe('true');
    expect(box.getAttribute('aria-describedby')).toBe('t:constraint:R1');
    expect(input.getAttribute('data-cutie-value-box')).toBe(box.id);
    expect(container.querySelector<HTMLElement>('.cutie-required-indicator')!.hidden).toBe(false);
    itemState.setInteractionState('disabled');
    expect(input.disabled).toBe(true);
    expect(input.hidden).toBe(false);
    expect(box.hidden).toBe(true);
  });

  it('is described by its constraint hint first, then its mark', () => {
    const container = render(
      'pattern-mask=".+" data-patternmask-message="Response required"',
      `<qti-default-value><qti-value>york</qti-value></qti-default-value>
       <qti-correct-response><qti-value>York</qti-value></qti-correct-response>`,
    );
    itemState.setInteractionState('readonly');
    const box = boxOf(container);
    const mark = markOf(container);
    expect(box.getAttribute('aria-describedby')).toBe(`t:constraint:R1 ${mark.id}`);
    // The required indicator sits right after the box holding the value and the mark
    const indicator = container.querySelector('.cutie-required-indicator')!;
    expect(mark.compareDocumentPosition(indicator) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('a numeric text entry', () => {
  const CONSTRAINT_ERROR = 'cutie-constraint-error';

  const render = (baseType: string, attributes = '') => {
    const itemState = new ItemStateImpl();
    const container = document.createElement('div');
    container.appendChild(transformInteraction(createQtiDocument(`
      <qti-response-declaration identifier="R1" cardinality="single" base-type="${baseType}"></qti-response-declaration>
      <qti-text-entry-interaction response-identifier="R1" ${attributes}></qti-text-entry-interaction>
    `), itemState));
    const input = container.querySelector('input')!;
    const indicator = container.querySelector<HTMLElement>('.cutie-required-indicator')!;
    const type = (text: string) => {
      input.value = text;
      input.dispatchEvent(new Event('input'));
    };
    return { itemState, input, indicator, type };
  };

  it('shows no marker until the entry is not a number', () => {
    const { input, indicator } = render('integer');
    expect(indicator.hidden).toBe(true);
    expect(input.getAttribute('aria-describedby')).toBe(indicator.id);
  });

  it.each([
    ['integer', '150', '150'],
    ['integer', '150.0', '150'],
    ['integer', '1e3', '1000'],
    ['float', '1.50', '1.50'],
  ])('submits a %s typed as %s', (baseType, text, value) => {
    const { itemState, type } = render(baseType);
    type(text);
    expect(itemState.collectAll()).toEqual({ responses: { R1: { base: { [baseType]: value } } }, valid: true, invalidCount: 0 });
  });

  it('accepts a blank', () => {
    expect(render('integer').itemState.collectAll()).toMatchObject({ responses: { R1: { base: null } }, valid: true });
  });

  it('refuses a decimal for an integer, with a message, until it is fixed', () => {
    const { itemState, input, indicator, type } = render('integer');
    type('2.5');
    expect(input.hasAttribute('aria-invalid')).toBe(false);

    expect(itemState.collectAll()).toMatchObject({ responses: { R1: { base: null } }, valid: false });
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(indicator.hidden).toBe(false);
    expect(indicator.classList.contains(CONSTRAINT_ERROR)).toBe(true);
    expect(indicator.title).toBe('Enter a whole number.');

    type('2');
    expect(input.hasAttribute('aria-invalid')).toBe(false);
    expect(indicator.hidden).toBe(true);
  });

  // A number input gives no value for text it can't read, such as "1e"
  it('refuses text the number input cannot read, rather than submitting a blank', () => {
    const { itemState, input, indicator } = render('float');
    Object.defineProperty(input, 'validity', { value: { badInput: true } });
    expect(itemState.collectAll().valid).toBe(false);
    expect(indicator.title).toBe('Enter a number.');
  });

  it('checks a pattern-mask against the text as typed, and says which check failed', () => {
    const { itemState, indicator, type } = render('float', 'pattern-mask="[0-9]+\\.[0-9]{2}" data-patternmask-message="Two decimal places"');
    expect(indicator.hidden).toBe(false);
    type('1.50');
    expect(itemState.collectAll()).toMatchObject({ responses: { R1: { base: { float: '1.50' } } }, valid: true });

    type('1.5');
    expect(itemState.collectAll().valid).toBe(false);
    expect(indicator.title).toBe('Two decimal places');
  });

  // cutie-core checks the mask against the text submitted, so the client does too
  it.each([
    ['150.0', '[0-9]{1,4}', true],
    ['1e3', '[0-9]{1,4}', true],
    ['150.0', '[0-9]+\\.0', false],
  ])('checks a pattern-mask against the integer submitted for %s', (text, mask, valid) => {
    const { itemState, type } = render('integer', `pattern-mask="${mask}"`);
    type(text);
    expect(itemState.collectAll().valid).toBe(valid);
  });
});
