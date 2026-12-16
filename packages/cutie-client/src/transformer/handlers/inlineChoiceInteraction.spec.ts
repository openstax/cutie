/* spell-checker: ignore textbox */
import { beforeEach, describe, expect, it } from 'vitest';
import { ItemStateImpl } from '../../state/itemState.js';
import { plainResponses } from '../../testing/plainValues.js';
import { createIdScope } from '../idScope.js';
import { registry } from '../registry.js';
import type { TransformContext } from '../types.js';

// Side-effect import to register the handler
import './inlineChoiceInteraction.js';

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
  const interaction = doc.querySelector('qti-inline-choice-interaction')!;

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

describe('inlineChoiceInteraction', () => {
  let itemState: ItemStateImpl;

  beforeEach(() => {
    itemState = new ItemStateImpl();
  });

  describe('missing response-identifier', () => {
    it('renders error element when response-identifier is absent', () => {
      const doc = createQtiDocument(`
        <qti-inline-choice-interaction>
          <qti-inline-choice identifier="A">Alpha</qti-inline-choice>
        </qti-inline-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      expect(container.querySelector('select')).toBeNull();
      expect(container.querySelector('.cutie-error-display')).not.toBeNull();
    });
  });

  describe('select rendering', () => {
    it('renders a select with correct class and data attribute', () => {
      const doc = createQtiDocument(`
        <qti-inline-choice-interaction response-identifier="R1">
          <qti-inline-choice identifier="A">Alpha</qti-inline-choice>
          <qti-inline-choice identifier="B">Beta</qti-inline-choice>
        </qti-inline-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const select = container.querySelector('select')!;
      expect(select).not.toBeNull();
      expect(select.className).toBe('cutie-inline-choice-interaction');
      expect(select.dataset.responseIdentifier).toBe('R1');
    });

    it('creates option elements from qti-inline-choice children', () => {
      const doc = createQtiDocument(`
        <qti-inline-choice-interaction response-identifier="R1">
          <qti-inline-choice identifier="A">Alpha</qti-inline-choice>
          <qti-inline-choice identifier="B">Beta</qti-inline-choice>
          <qti-inline-choice identifier="C">Gamma</qti-inline-choice>
        </qti-inline-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const options = container.querySelectorAll('option');
      // placeholder + 3 choices
      expect(options.length).toBe(4);
      expect(options[1].value).toBe('A');
      expect(options[1].textContent).toBe('Alpha');
      expect(options[2].value).toBe('B');
      expect(options[2].textContent).toBe('Beta');
      expect(options[3].value).toBe('C');
      expect(options[3].textContent).toBe('Gamma');
    });
  });

  describe('placeholder option', () => {
    it('has accessible prompt text and is disabled/hidden', () => {
      const doc = createQtiDocument(`
        <qti-inline-choice-interaction response-identifier="R1">
          <qti-inline-choice identifier="A">Alpha</qti-inline-choice>
        </qti-inline-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const placeholder = container.querySelector('option')!;
      expect(placeholder.value).toBe('');
      expect(placeholder.textContent).toBe('Select\u2026');
      expect(placeholder.disabled).toBe(true);
      expect(placeholder.hidden).toBe(true);
    });
  });

  describe('default value', () => {
    it('pre-populates select from qti-default-value', () => {
      const doc = createQtiDocument(`
        <qti-response-declaration identifier="R1" cardinality="single" base-type="identifier">
          <qti-default-value>
            <qti-value>B</qti-value>
          </qti-default-value>
        </qti-response-declaration>
        <qti-inline-choice-interaction response-identifier="R1">
          <qti-inline-choice identifier="A">Alpha</qti-inline-choice>
          <qti-inline-choice identifier="B">Beta</qti-inline-choice>
        </qti-inline-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const select = container.querySelector('select')!;
      expect(select.value).toBe('B');
    });
  });

  describe('constraint rendering', () => {
    it('does not render indicator when not constrained', () => {
      const doc = createQtiDocument(`
        <qti-inline-choice-interaction response-identifier="R1">
          <qti-inline-choice identifier="A">Alpha</qti-inline-choice>
          <qti-inline-choice identifier="B">Beta</qti-inline-choice>
        </qti-inline-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      expect(container.querySelector('.cutie-required-indicator')).toBeNull();
    });

    it('renders indicator when required="true"', () => {
      const doc = createQtiDocument(`
        <qti-inline-choice-interaction response-identifier="R1" required="true">
          <qti-inline-choice identifier="A">Alpha</qti-inline-choice>
          <qti-inline-choice identifier="B">Beta</qti-inline-choice>
        </qti-inline-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const indicator = container.querySelector('.cutie-required-indicator');
      expect(indicator).not.toBeNull();
      // The "*" is drawn by CSS; the indicator's text is its message, a sentence
      expect(indicator!.textContent).toBe('Selection required.');
      expect(indicator!.hasAttribute('aria-label')).toBe(false);
      expect(indicator!.getAttribute('title')).toBe('Selection required');
    });

    it('keeps the select and indicator together in one wrapper', () => {
      const doc = createQtiDocument(`
        <qti-inline-choice-interaction response-identifier="R1" required="true">
          <qti-inline-choice identifier="A">Alpha</qti-inline-choice>
        </qti-inline-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const wrapper = container.querySelector('.cutie-inline-required')!;
      expect(wrapper.querySelector('select')).not.toBeNull();
      expect(wrapper.lastElementChild!.classList.contains('cutie-required-indicator')).toBe(true);
    });

    it('does not wrap the select when unconstrained', () => {
      const doc = createQtiDocument(`
        <qti-inline-choice-interaction response-identifier="R1">
          <qti-inline-choice identifier="A">Alpha</qti-inline-choice>
        </qti-inline-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      expect(container.querySelector('.cutie-inline-required')).toBeNull();
    });

    it('uses data-min-selections-message as indicator title', () => {
      const doc = createQtiDocument(`
        <qti-inline-choice-interaction response-identifier="R1" required="true"
          data-min-selections-message="Please choose an answer">
          <qti-inline-choice identifier="A">Alpha</qti-inline-choice>
          <qti-inline-choice identifier="B">Beta</qti-inline-choice>
        </qti-inline-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const indicator = container.querySelector('.cutie-required-indicator');
      expect(indicator!.getAttribute('title')).toBe('Please choose an answer');
    });

    it('renders indicator when min-choices >= 1', () => {
      const doc = createQtiDocument(`
        <qti-inline-choice-interaction response-identifier="R1" min-choices="1">
          <qti-inline-choice identifier="A">Alpha</qti-inline-choice>
          <qti-inline-choice identifier="B">Beta</qti-inline-choice>
        </qti-inline-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      expect(container.querySelector('.cutie-required-indicator')).not.toBeNull();
    });

    it('sets aria-required="true" on select when constrained', () => {
      const doc = createQtiDocument(`
        <qti-inline-choice-interaction response-identifier="R1" required="true">
          <qti-inline-choice identifier="A">Alpha</qti-inline-choice>
          <qti-inline-choice identifier="B">Beta</qti-inline-choice>
        </qti-inline-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const select = container.querySelector('select')!;
      expect(select.getAttribute('aria-required')).toBe('true');
    });
  });

  describe('accessor validation', () => {
    it('returns valid:true when unconstrained and no selection', () => {
      const doc = createQtiDocument(`
        <qti-inline-choice-interaction response-identifier="R1">
          <qti-inline-choice identifier="A">Alpha</qti-inline-choice>
          <qti-inline-choice identifier="B">Beta</qti-inline-choice>
        </qti-inline-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const result = itemState.collectAll();
      expect(result.valid).toBe(true);
      expect(plainResponses(result.responses)).toEqual({ R1: null });
    });

    it('returns valid:false when constrained and no selection', () => {
      const doc = createQtiDocument(`
        <qti-inline-choice-interaction response-identifier="R1" required="true">
          <qti-inline-choice identifier="A">Alpha</qti-inline-choice>
          <qti-inline-choice identifier="B">Beta</qti-inline-choice>
        </qti-inline-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const result = itemState.collectAll();
      expect(result.valid).toBe(false);
      expect(result.invalidCount).toBe(1);
    });

    it('returns valid:true when constrained and selection made', () => {
      const doc = createQtiDocument(`
        <qti-inline-choice-interaction response-identifier="R1" required="true">
          <qti-inline-choice identifier="A">Alpha</qti-inline-choice>
          <qti-inline-choice identifier="B">Beta</qti-inline-choice>
        </qti-inline-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const select = container.querySelector('select')!;
      select.value = 'A';

      const result = itemState.collectAll();
      expect(result.valid).toBe(true);
      expect(plainResponses(result.responses)).toEqual({ R1: 'A' });
    });

    it('sets aria-invalid on select when invalid', () => {
      const doc = createQtiDocument(`
        <qti-inline-choice-interaction response-identifier="R1" required="true">
          <qti-inline-choice identifier="A">Alpha</qti-inline-choice>
          <qti-inline-choice identifier="B">Beta</qti-inline-choice>
        </qti-inline-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      itemState.collectAll();

      const select = container.querySelector('select')!;
      expect(select.getAttribute('aria-invalid')).toBe('true');
    });

    it('clears error state when selection becomes valid', () => {
      const doc = createQtiDocument(`
        <qti-inline-choice-interaction response-identifier="R1" required="true">
          <qti-inline-choice identifier="A">Alpha</qti-inline-choice>
          <qti-inline-choice identifier="B">Beta</qti-inline-choice>
        </qti-inline-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const select = container.querySelector('select')!;

      // First: invalid
      itemState.collectAll();
      expect(select.getAttribute('aria-invalid')).toBe('true');

      // Second: valid
      select.value = 'A';
      const result = itemState.collectAll();
      expect(result.valid).toBe(true);
      expect(select.hasAttribute('aria-invalid')).toBe(false);
    });

    it('clears error immediately on user selection without collectAll', () => {
      const doc = createQtiDocument(`
        <qti-inline-choice-interaction response-identifier="R1" required="true">
          <qti-inline-choice identifier="A">Alpha</qti-inline-choice>
          <qti-inline-choice identifier="B">Beta</qti-inline-choice>
        </qti-inline-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const select = container.querySelector('select')!;

      // Trigger invalid state
      itemState.collectAll();
      expect(select.getAttribute('aria-invalid')).toBe('true');

      const indicator = container.querySelector('.cutie-required-indicator')!;
      expect(indicator.classList.contains('cutie-constraint-error')).toBe(true);

      // User makes a selection — error should clear without collectAll
      select.value = 'A';
      select.dispatchEvent(new Event('change'));

      expect(select.hasAttribute('aria-invalid')).toBe(false);
      expect(indicator.classList.contains('cutie-constraint-error')).toBe(false);
    });

    it('shows error state on indicator when invalid', () => {
      const doc = createQtiDocument(`
        <qti-inline-choice-interaction response-identifier="R1" required="true">
          <qti-inline-choice identifier="A">Alpha</qti-inline-choice>
          <qti-inline-choice identifier="B">Beta</qti-inline-choice>
        </qti-inline-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      itemState.collectAll();

      const indicator = container.querySelector('.cutie-required-indicator')!;
      expect(indicator.classList.contains('cutie-constraint-error')).toBe(true);
    });
  });

  describe('qti-input-width sizing', () => {
    it('sets width from qti-input-width-6 class', () => {
      const doc = createQtiDocument(`
        <qti-inline-choice-interaction response-identifier="R1" class="qti-input-width-6">
          <qti-inline-choice identifier="A">Alpha</qti-inline-choice>
        </qti-inline-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const select = container.querySelector('select')!;
      expect(select.style.width).toBe('10ch');
      expect(select.style.minWidth).toBe('0');
    });

    it('sets width from qti-input-width-72 class', () => {
      const doc = createQtiDocument(`
        <qti-inline-choice-interaction response-identifier="R1" class="qti-input-width-72">
          <qti-inline-choice identifier="A">Alpha</qti-inline-choice>
        </qti-inline-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const select = container.querySelector('select')!;
      expect(select.style.width).toBe('76ch');
    });

    it('does not set inline width when no class is present', () => {
      const doc = createQtiDocument(`
        <qti-inline-choice-interaction response-identifier="R1">
          <qti-inline-choice identifier="A">Alpha</qti-inline-choice>
        </qti-inline-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const select = container.querySelector('select')!;
      expect(select.style.width).toBe('');
    });

    it('parses width when mixed with other classes', () => {
      const doc = createQtiDocument(`
        <qti-inline-choice-interaction response-identifier="R1" class="foo qti-input-width-15 bar">
          <qti-inline-choice identifier="A">Alpha</qti-inline-choice>
        </qti-inline-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const select = container.querySelector('select')!;
      expect(select.style.width).toBe('19ch');
    });
  });

  describe('data-prompt', () => {
    it('uses data-prompt as placeholder text', () => {
      const doc = createQtiDocument(`
        <qti-inline-choice-interaction response-identifier="R1" data-prompt="Choose one">
          <qti-inline-choice identifier="A">Alpha</qti-inline-choice>
        </qti-inline-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const placeholder = container.querySelector('option')!;
      expect(placeholder.textContent).toBe('Choose one');
    });

    it('defaults to "Select\u2026" when data-prompt is absent', () => {
      const doc = createQtiDocument(`
        <qti-inline-choice-interaction response-identifier="R1">
          <qti-inline-choice identifier="A">Alpha</qti-inline-choice>
        </qti-inline-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const placeholder = container.querySelector('option')!;
      expect(placeholder.textContent).toBe('Select\u2026');
    });
  });

  describe('disabled state', () => {
    it('disables select when interactions are disabled', () => {
      const doc = createQtiDocument(`
        <qti-inline-choice-interaction response-identifier="R1">
          <qti-inline-choice identifier="A">Alpha</qti-inline-choice>
        </qti-inline-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const select = container.querySelector('select')!;
      expect(select.disabled).toBe(false);

      itemState.setInteractionState('disabled');
      expect(select.disabled).toBe(true);
    });

    it('re-enables select when interactions are re-enabled', () => {
      const doc = createQtiDocument(`
        <qti-inline-choice-interaction response-identifier="R1">
          <qti-inline-choice identifier="A">Alpha</qti-inline-choice>
        </qti-inline-choice-interaction>
      `);

      itemState.setInteractionState('disabled');
      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const select = container.querySelector('select')!;
      expect(select.disabled).toBe(true);

      itemState.setInteractionState('enabled');
      expect(select.disabled).toBe(false);
    });
  });
});

describe('inlineChoiceInteraction evaluation', () => {
  let itemState: ItemStateImpl;

  beforeEach(() => {
    itemState = new ItemStateImpl();
  });

  function render(interactionAttrs: string, declaration: string): HTMLElement {
    const doc = createQtiDocument(`
      <qti-response-declaration identifier="R1" cardinality="single" base-type="identifier">
        ${declaration}
      </qti-response-declaration>
      <p>The capital of France is
        <qti-inline-choice-interaction response-identifier="R1" ${interactionAttrs}>
          <qti-inline-choice identifier="LYON">Lyon</qti-inline-choice>
          <qti-inline-choice identifier="PARIS">Paris</qti-inline-choice>
        </qti-inline-choice-interaction>.
      </p>
    `);
    const container = document.createElement('div');
    container.appendChild(transformInteraction(doc, itemState));
    return container;
  }

  /**
   * The mark: in one box with the value box, after it (see combineInText),
   * in the select's place
   */
  const markOf = (container: HTMLElement) => {
    const mark = container.querySelector<HTMLElement>('.cutie-answer-mark')!;
    const box = container.querySelector('.cutie-inline-choice-value')!;
    const combined = mark.closest('.cutie-answer-combined')!;
    expect(combined.contains(box)).toBe(true);
    expect(box.compareDocumentPosition(mark) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // In the select's place, right after it
    expect(container.querySelector('select')!.compareDocumentPosition(combined) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    return mark;
  };
  const textOf = (mark: Element) => mark.textContent!.replace('⁠', '');
  /** The grade leading the box that holds the value box (see combineInText) */
  const gradeIn = (container: HTMLElement) =>
    container.querySelector('.cutie-answer-combined')!.querySelector(':scope > .cutie-answer-grade');

  it('renders nothing when there is no correct response', () => {
    const container = render('', '<qti-default-value><qti-value>LYON</qti-value></qti-default-value>');
    expect(container.querySelector('.cutie-answer-mark')).toBeNull();
  });

  it('gives the correct choice by its displayed text right after the select, read in order', () => {
    const container = render(
      '',
      `<qti-default-value><qti-value>LYON</qti-value></qti-default-value>
       <qti-correct-response><qti-value>PARIS</qti-value></qti-correct-response>`,
    );
    const select = container.querySelector('select')!;
    const mark = markOf(container);
    expect(textOf(mark)).toBe('Correct answer: Paris.');
    expect(mark.hasAttribute('aria-hidden')).toBe(false);
    expect(select.hasAttribute('aria-describedby')).toBe(false);
    // The learner's answer stays in the select
    expect(select.value).toBe('LYON');
  });

  it('judges nothing without core\'s stamp, even a choice in the correct response', () => {
    const container = render(
      '',
      `<qti-default-value><qti-value>PARIS</qti-value></qti-default-value>
       <qti-correct-response><qti-value>PARIS</qti-value></qti-correct-response>`,
    );
    expect(gradeIn(container)).toBeNull();
    expect(textOf(markOf(container))).toBe('Correct answer: Paris.');
    expect(container.querySelector<HTMLElement>('.cutie-inline-choice-value')!.dataset.cutieAnswer).toBe('yours');
  });

  it('leads the box with a correct choice\'s icon alone, its words read, and no key value', () => {
    const container = render(
      'data-cutie-key-match=""',
      `<qti-default-value><qti-value>LYON</qti-value></qti-default-value>
       <qti-correct-response><qti-value>PARIS</qti-value></qti-correct-response>`,
    );
    const grade = gradeIn(container)!;
    expect(grade.classList.contains('cutie-answer-grade--correct')).toBe(true);
    expect(grade.classList.contains('cutie-answer-grade--icon-only')).toBe(true);
    expect(textOf(grade)).toBe('Correct,');
    expect(container.querySelector('.cutie-answer-mark')).toBeNull();
    const box = container.querySelector<HTMLElement>('.cutie-inline-choice-value')!;
    expect(box.dataset.cutieAnswer).toBe('yours-correct');
    expect(box.getAttribute('aria-describedby')).toBe(grade.id);
  });

  it('leads the box with an incorrect or partially correct choice\'s icon, then gives the correct choice', () => {
    for (const [stamp, grade] of [['data-cutie-key-mismatch', 'incorrect'], ['data-cutie-key-partial', 'partial']]) {
      document.body.replaceChildren();
      const container = render(
        `${stamp}=""`,
        `<qti-default-value><qti-value>LYON</qti-value></qti-default-value>
         <qti-correct-response><qti-value>PARIS</qti-value></qti-correct-response>`,
      );
      expect(gradeIn(container)!.classList.contains(`cutie-answer-grade--${grade}`)).toBe(true);
      expect(textOf(markOf(container))).toBe('Correct answer: Paris.');
      expect(container.querySelector<HTMLElement>('.cutie-inline-choice-value')!.dataset.cutieAnswer).toBe(`yours-${grade}`);
    }
  });

  it('keeps the required indicator once read only, after the box holding the value and the mark', () => {
    const container = render(
      'required="true"',
      '<qti-correct-response><qti-value>PARIS</qti-value></qti-correct-response>',
    );
    const select = container.querySelector('select')!;
    const indicator = container.querySelector<HTMLElement>('.cutie-required-indicator')!;
    itemState.setInteractionState('readonly');
    expect(indicator.hidden).toBe(false);
    expect(select.getAttribute('aria-describedby')).toBe('t:constraint:R1');
    expect(select.getAttribute('aria-required')).toBe('true');
    expect(markOf(container).compareDocumentPosition(indicator) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The select itself stays natively disabled: it has no read-only state
    expect(select.disabled).toBe(true);
  });

  it('shows a read-only value box in place of the select once final, described by its hint then its mark', () => {
    const container = render(
      'required="true"',
      `<qti-default-value><qti-value>LYON</qti-value></qti-default-value>
       <qti-correct-response><qti-value>PARIS</qti-value></qti-correct-response>`,
    );
    const select = container.querySelector('select')!;
    const box = container.querySelector<HTMLElement>('.cutie-inline-choice-value')!;
    // While answering, the select
    expect(box.hidden).toBe(true);
    expect(select.hidden).toBe(false);

    itemState.setInteractionState('readonly');
    expect(select.hidden).toBe(true);
    expect(box.hidden).toBe(false);
    // The learner's choice as text, focusable, read only
    expect(box.textContent).toBe('Lyon');
    expect(box.tabIndex).toBe(0);
    // In the select's role, a combobox, read only
    expect(box.getAttribute('role')).toBe('combobox');
    expect(box.getAttribute('aria-expanded')).toBe('false');
    expect(box.getAttribute('aria-readonly')).toBe('true');
    // Not required once final: the hint stays as its description
    expect(box.hasAttribute('aria-required')).toBe(false);
    // Its state and its description: the hint, then the mark
    const mark = markOf(container);
    expect(box.dataset.cutieAnswer).toBe('yours');
    expect(box.getAttribute('aria-describedby')).toBe(`t:constraint:R1 ${mark.id}`);
    // Never part of a context label
    expect(box.hasAttribute('data-cutie-not-label')).toBe(true);

    itemState.setInteractionState('enabled');
    expect(select.hidden).toBe(false);
    expect(box.hidden).toBe(true);
  });
});
