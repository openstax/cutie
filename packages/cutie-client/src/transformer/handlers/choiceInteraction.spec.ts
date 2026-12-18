import { afterEach, beforeEach, describe, expect, it, onTestFinished } from 'vitest';
import { ItemStateImpl } from '../../state/itemState.js';
import { plainResponses } from '../../testing/plainValues.js';
import { createIdScope } from '../idScope.js';
import { registry } from '../registry.js';
import type { TransformContext } from '../types.js';

// Side-effect import to register the handler
import './choiceInteraction.js';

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
  const interaction = doc.querySelector('qti-choice-interaction')!;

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

describe('choiceInteraction validation', () => {
  let itemState: ItemStateImpl;

  beforeEach(() => {
    itemState = new ItemStateImpl();
  });

  describe('constraint text rendering', () => {
    it('renders constraint text for multi-select with min-choices', () => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="3" min-choices="2">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
          <qti-simple-choice identifier="C">C</qti-simple-choice>
        </qti-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const constraintEl = container.querySelector('.cutie-constraint-text');
      expect(constraintEl).not.toBeNull();
      expect(constraintEl!.textContent).toBe('Select between 2 and 3 choices.');
    });

    it('renders "at least N" text when only min-choices is set (max-choices=0)', () => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="0" min-choices="2">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
          <qti-simple-choice identifier="C">C</qti-simple-choice>
        </qti-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const constraintEl = container.querySelector('.cutie-constraint-text');
      expect(constraintEl).not.toBeNull();
      expect(constraintEl!.textContent).toBe('Select at least 2 choices.');
    });

    it('renders "Select N" text for multi-select when min-choices equals max-choices', () => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="3" min-choices="3">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
          <qti-simple-choice identifier="C">C</qti-simple-choice>
          <qti-simple-choice identifier="D">D</qti-simple-choice>
        </qti-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const constraintEl = container.querySelector('.cutie-constraint-text');
      expect(constraintEl).not.toBeNull();
      expect(constraintEl!.textContent).toBe('Select 3 choices.');
    });

    it('renders "Select up to N" text for multi-select with max-only (no min-choices)', () => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="2">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
          <qti-simple-choice identifier="C">C</qti-simple-choice>
        </qti-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const constraintEl = container.querySelector('.cutie-constraint-text');
      expect(constraintEl).not.toBeNull();
      expect(constraintEl!.textContent).toBe('Select up to 2 choices.');
    });

    it('renders "Select an answer." for single-select with min-choices', () => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="1" min-choices="1">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
        </qti-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const constraintEl = container.querySelector('.cutie-constraint-text');
      expect(constraintEl).not.toBeNull();
      expect(constraintEl!.textContent).toBe('Select an answer.');
    });

    it('does not render constraint text for single-select without min-choices', () => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="1">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
        </qti-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      expect(container.querySelector('.cutie-constraint-text')).toBeNull();
    });

    it('sets aria-describedby on fieldset linking to constraint text', () => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="3" min-choices="2">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
          <qti-simple-choice identifier="C">C</qti-simple-choice>
        </qti-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const fieldset = container.querySelector('fieldset')!;
      const constraintEl = container.querySelector('.cutie-constraint-text')!;
      expect(fieldset.getAttribute('aria-describedby')).toBe(constraintEl.id);
    });
  });

  describe('accessor validation', () => {
    it('returns valid:true when enough choices are selected', () => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="3" min-choices="2">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
          <qti-simple-choice identifier="C">C</qti-simple-choice>
        </qti-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      // Check two checkboxes
      const inputs = container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
      inputs[0]!.checked = true;
      inputs[1]!.checked = true;

      const result = itemState.collectAll();
      expect(result.valid).toBe(true);
      expect(plainResponses(result.responses)).toEqual({ R1: ['A', 'B'] });
    });

    it('returns invalid result from collectAll when too few selected', () => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="3" min-choices="2">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
          <qti-simple-choice identifier="C">C</qti-simple-choice>
        </qti-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      // Only check one
      const inputs = container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
      inputs[0]!.checked = true;

      const result = itemState.collectAll();
      expect(result.valid).toBe(false);
      expect(result.invalidCount).toBe(1);
    });

    it('sets aria-invalid and error class on constraint text when invalid', () => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="3" min-choices="2">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
          <qti-simple-choice identifier="C">C</qti-simple-choice>
        </qti-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      // Only check one (below min-choices of 2)
      const inputs = container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
      inputs[0]!.checked = true;

      itemState.collectAll();

      const fieldset = container.querySelector('fieldset')!;
      expect(fieldset.getAttribute('aria-invalid')).toBe('true');

      const constraintEl = container.querySelector('.cutie-constraint-text')!;
      expect(constraintEl.classList.contains('cutie-constraint-error')).toBe(true);
    });

    it('clears error state when selections become valid', () => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="3" min-choices="2">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
          <qti-simple-choice identifier="C">C</qti-simple-choice>
        </qti-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const inputs = container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
      const fieldset = container.querySelector('fieldset')!;

      // First: invalid (one checked, min is 2)
      inputs[0]!.checked = true;
      itemState.collectAll();
      expect(fieldset.getAttribute('aria-invalid')).toBe('true');

      // Second: valid (two checked)
      inputs[1]!.checked = true;
      const result = itemState.collectAll();
      expect(result.valid).toBe(true);
      expect(plainResponses(result.responses)).toEqual({ R1: ['A', 'B'] });
      expect(fieldset.hasAttribute('aria-invalid')).toBe(false);
    });

    it('sets error state on single-select constraint text when no answer selected', () => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="1" min-choices="1">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
        </qti-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      // No selection — should be invalid
      itemState.collectAll();

      const fieldset = container.querySelector('fieldset')!;
      expect(fieldset.getAttribute('aria-invalid')).toBe('true');

      const constraintEl = container.querySelector('.cutie-constraint-text')!;
      expect(constraintEl.classList.contains('cutie-constraint-error')).toBe(true);
    });

    it('returns valid:true for single-select when max-choices is omitted (defaults to 1)', () => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
        </qti-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      // Should render as radio buttons (single-select)
      const radios = container.querySelectorAll<HTMLInputElement>('input[type="radio"]');
      expect(radios.length).toBe(2);

      // Should not render an error
      expect(container.querySelector('.cutie-error')).toBeNull();

      // data-max-choices should be "1"
      const interactionDiv = container.querySelector('.cutie-choice-interaction')!;
      expect(interactionDiv.getAttribute('data-max-choices')).toBe('1');
    });

    it('returns valid:true when no min-choices constraint', () => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="2">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
        </qti-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      // No selections — should still be valid (no min constraint)
      const result = itemState.collectAll();
      expect(result.valid).toBe(true);
      expect(plainResponses(result.responses)).toEqual({ R1: null });
    });
  });

  describe('response shape', () => {
    const select = (cardinality: string, maxChoices: string, selected: string[]) => {
      const doc = createQtiDocument(`
        <qti-response-declaration identifier="R1" cardinality="${cardinality}" base-type="identifier"></qti-response-declaration>
        <qti-choice-interaction response-identifier="R1" max-choices="${maxChoices}">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
        </qti-choice-interaction>
      `);
      const container = document.createElement('div');
      container.appendChild(transformInteraction(doc, itemState));
      for (const value of selected) {
        container.querySelector<HTMLInputElement>(`input[value="${value}"]`)!.checked = true;
      }
      return { container, response: plainResponses(itemState.collectAll().responses).R1 };
    };

    it('submits an array from radios bound to a multiple response', () => {
      const { container, response } = select('multiple', '1', ['A']);
      expect(container.querySelectorAll('input[type="radio"]')).toHaveLength(2);
      expect(response).toEqual(['A']);
    });

    it('submits one identifier for a single response', () => {
      expect(select('single', '1', ['A']).response).toBe('A');
    });

    it('submits an array from checkboxes', () => {
      expect(select('multiple', '0', ['A', 'B']).response).toEqual(['A', 'B']);
    });

    it.each([['single', '1'], ['multiple', '1'], ['multiple', '0']])(
      'submits null when nothing is checked (%s response, max-choices %s)',
      (cardinality, maxChoices) => {
        expect(select(cardinality, maxChoices, []).response).toBeNull();
      }
    );
  });

  describe('interactive validation clearing', () => {
    it('clears error on radio selection', () => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="1" min-choices="1">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
        </qti-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const fieldset = container.querySelector('fieldset')!;
      const inputs = container.querySelectorAll<HTMLInputElement>('input[type="radio"]');

      // Trigger validation error via collectAll with nothing selected
      itemState.collectAll();
      expect(fieldset.getAttribute('aria-invalid')).toBe('true');

      // Select a radio and dispatch change event
      inputs[0]!.checked = true;
      inputs[0]!.dispatchEvent(new Event('change', { bubbles: true }));

      // Error should be cleared immediately
      expect(fieldset.hasAttribute('aria-invalid')).toBe(false);
      const constraintEl = container.querySelector('.cutie-constraint-text')!;
      expect(constraintEl.classList.contains('cutie-constraint-error')).toBe(false);
    });

    it('clears error on checkbox selection when minChoices met', () => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="0" min-choices="2">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
          <qti-simple-choice identifier="C">C</qti-simple-choice>
        </qti-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const fieldset = container.querySelector('fieldset')!;
      const inputs = container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');

      // Check one (below min), trigger error
      inputs[0]!.checked = true;
      itemState.collectAll();
      expect(fieldset.getAttribute('aria-invalid')).toBe('true');

      // Check a second (meets min) and dispatch change
      inputs[1]!.checked = true;
      inputs[1]!.dispatchEvent(new Event('change', { bubbles: true }));

      // Error should be cleared
      expect(fieldset.hasAttribute('aria-invalid')).toBe(false);
      const constraintEl = container.querySelector('.cutie-constraint-text')!;
      expect(constraintEl.classList.contains('cutie-constraint-error')).toBe(false);
    });

    it('keeps error when checkbox count still below minChoices', () => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="0" min-choices="3">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
          <qti-simple-choice identifier="C">C</qti-simple-choice>
          <qti-simple-choice identifier="D">D</qti-simple-choice>
        </qti-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const fieldset = container.querySelector('fieldset')!;
      const inputs = container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');

      // Check one (below min of 3), trigger error
      inputs[0]!.checked = true;
      itemState.collectAll();
      expect(fieldset.getAttribute('aria-invalid')).toBe('true');

      // Check a second (still below min of 3) and dispatch change
      inputs[1]!.checked = true;
      inputs[1]!.dispatchEvent(new Event('change', { bubbles: true }));

      // Error should persist
      expect(fieldset.getAttribute('aria-invalid')).toBe('true');
      const constraintEl = container.querySelector('.cutie-constraint-text')!;
      expect(constraintEl.classList.contains('cutie-constraint-error')).toBe(true);
    });
  });

  describe('QTI conformance', () => {
    it('forwards QTI shared vocabulary classes to the container', () => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="1"
          class="qti-labels-none qti-choices-stacking-2">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
        </qti-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const interaction = container.querySelector('.cutie-choice-interaction')!;
      expect(interaction.classList.contains('qti-labels-none')).toBe(true);
      expect(interaction.classList.contains('qti-choices-stacking-2')).toBe(true);
    });

    it('forwards QTI classes on simple-choice elements to labels', () => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="1">
          <qti-simple-choice identifier="A" class="qti-choice-highlight">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
        </qti-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const labels = container.querySelectorAll('.cutie-simple-choice');
      expect(labels[0]!.classList.contains('qti-choice-highlight')).toBe(true);
      expect(labels[1]!.classList.contains('qti-choice-highlight')).toBe(false);
    });

    it('applies horizontal orientation class to container from orientation attribute', () => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="1" orientation="horizontal">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
        </qti-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const interaction = container.querySelector('.cutie-choice-interaction')!;
      expect(interaction.classList.contains('qti-orientation-horizontal')).toBe(true);
    });

    it('does not add orientation class from attribute when vocab class is present', () => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="1"
          orientation="horizontal" class="qti-orientation-horizontal">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
        </qti-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const interaction = container.querySelector('.cutie-choice-interaction')!;
      // Should have exactly one instance from the forwarded vocab class
      expect(interaction.classList.contains('qti-orientation-horizontal')).toBe(true);
    });

    it('does not apply orientation class when orientation is vertical (default)', () => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="1">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
        </qti-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const interaction = container.querySelector('.cutie-choice-interaction')!;
      expect(interaction.classList.contains('qti-orientation-horizontal')).toBe(false);
    });

    it('shows auto-generated hint initially even when data-min-selections-message is set', () => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="3" min-choices="2"
          data-min-selections-message="Pick at least two">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
          <qti-simple-choice identifier="C">C</qti-simple-choice>
        </qti-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const constraintEl = container.querySelector('.cutie-constraint-text');
      expect(constraintEl).not.toBeNull();
      // Initial text is the auto-generated hint, not the custom message
      expect(constraintEl!.textContent).toBe('Select between 2 and 3 choices.');
    });

    it('shows custom data-min-selections-message on min-choices violation', () => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="3" min-choices="2"
          data-min-selections-message="Pick at least two">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
          <qti-simple-choice identifier="C">C</qti-simple-choice>
        </qti-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      // Select only 1 (below min of 2) and trigger validation
      const inputs = container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
      inputs[0]!.checked = true;
      itemState.collectAll();

      const constraintEl = container.querySelector('.cutie-constraint-text');
      expect(constraintEl!.textContent).toBe('Pick at least two');
    });

    it('shows auto-generated hint initially even when data-max-selections-message is set', () => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="2"
          data-max-selections-message="No more than two please">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
          <qti-simple-choice identifier="C">C</qti-simple-choice>
        </qti-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const constraintEl = container.querySelector('.cutie-constraint-text');
      expect(constraintEl).not.toBeNull();
      // Initial text is the auto-generated hint, not the custom message
      expect(constraintEl!.textContent).toBe('Select up to 2 choices.');
    });

    it('shows custom data-max-selections-message on over-selection', () => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="2"
          data-max-selections-message="No more than two please">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
          <qti-simple-choice identifier="C">C</qti-simple-choice>
        </qti-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      // Select all 3 (exceeds max of 2)
      const inputs = container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
      inputs[0]!.checked = true;
      inputs[1]!.checked = true;
      inputs[2]!.checked = true;
      inputs[2]!.dispatchEvent(new Event('change', { bubbles: true }));

      const constraintEl = container.querySelector('.cutie-constraint-text');
      expect(constraintEl!.textContent).toBe('No more than two please');
      expect(constraintEl!.classList.contains('cutie-constraint-error')).toBe(true);
    });

    describe('label vocabulary classes', () => {
      const labelClasses = [
        'qti-labels-decimal',
        'qti-labels-lower-alpha',
        'qti-labels-upper-alpha',
      ];

      const suffixClasses = [
        'qti-labels-suffix-period',
        'qti-labels-suffix-parenthesis',
      ];

      for (const labelClass of labelClasses) {
        it(`forwards ${labelClass} to the container`, () => {
          const doc = createQtiDocument(`
            <qti-choice-interaction response-identifier="R1" max-choices="1"
              class="${labelClass}">
              <qti-simple-choice identifier="A">A</qti-simple-choice>
              <qti-simple-choice identifier="B">B</qti-simple-choice>
            </qti-choice-interaction>
          `);

          const fragment = transformInteraction(doc, itemState);
          const container = document.createElement('div');
          container.appendChild(fragment);

          const interaction = container.querySelector('.cutie-choice-interaction')!;
          expect(interaction.classList.contains(labelClass)).toBe(true);
        });
      }

      for (const suffixClass of suffixClasses) {
        it(`forwards ${suffixClass} to the container`, () => {
          const doc = createQtiDocument(`
            <qti-choice-interaction response-identifier="R1" max-choices="1"
              class="qti-labels-decimal ${suffixClass}">
              <qti-simple-choice identifier="A">A</qti-simple-choice>
              <qti-simple-choice identifier="B">B</qti-simple-choice>
            </qti-choice-interaction>
          `);

          const fragment = transformInteraction(doc, itemState);
          const container = document.createElement('div');
          container.appendChild(fragment);

          const interaction = container.querySelector('.cutie-choice-interaction')!;
          expect(interaction.classList.contains(suffixClass)).toBe(true);
          expect(interaction.classList.contains('qti-labels-decimal')).toBe(true);
        });
      }

      it('forwards combined label and suffix classes', () => {
        const doc = createQtiDocument(`
          <qti-choice-interaction response-identifier="R1" max-choices="1"
            class="qti-labels-upper-alpha qti-labels-suffix-parenthesis">
            <qti-simple-choice identifier="A">A</qti-simple-choice>
            <qti-simple-choice identifier="B">B</qti-simple-choice>
            <qti-simple-choice identifier="C">C</qti-simple-choice>
          </qti-choice-interaction>
        `);

        const fragment = transformInteraction(doc, itemState);
        const container = document.createElement('div');
        container.appendChild(fragment);

        const interaction = container.querySelector('.cutie-choice-interaction')!;
        expect(interaction.classList.contains('qti-labels-upper-alpha')).toBe(true);
        expect(interaction.classList.contains('qti-labels-suffix-parenthesis')).toBe(true);
      });

      it('renders correct DOM structure for CSS counter labels', () => {
        const doc = createQtiDocument(`
          <qti-choice-interaction response-identifier="R1" max-choices="1"
            class="qti-labels-decimal qti-labels-suffix-period">
            <qti-simple-choice identifier="A">A</qti-simple-choice>
            <qti-simple-choice identifier="B">B</qti-simple-choice>
            <qti-simple-choice identifier="C">C</qti-simple-choice>
          </qti-choice-interaction>
        `);

        const fragment = transformInteraction(doc, itemState);
        const container = document.createElement('div');
        container.appendChild(fragment);

        // Verify structural prerequisites for CSS counters:
        // 1. Container has the label class
        const interaction = container.querySelector('.cutie-choice-interaction')!;
        expect(interaction.classList.contains('qti-labels-decimal')).toBe(true);
        expect(interaction.classList.contains('qti-labels-suffix-period')).toBe(true);

        // 2. Choice group exists (counter-reset target)
        const group = interaction.querySelector('.cutie-simple-choice-group');
        expect(group).not.toBeNull();

        // 3. Simple choices exist as direct children of group (counter-increment targets)
        const choices = group!.querySelectorAll('.cutie-simple-choice');
        expect(choices.length).toBe(3);
      });
    });

    describe('stacking classes', () => {
      /** Render an interaction, collecting the stylesheets the handler adds */
      const stacked = (classes: string, attrs = '', count = 6) => {
        const doc = createQtiDocument(`
          <qti-choice-interaction response-identifier="R1" max-choices="1" class="${classes}" ${attrs}>
            <qti-prompt>Pick one:</qti-prompt>
            ${['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].slice(0, count).map((id) => `<qti-simple-choice identifier="${id}">${id}</qti-simple-choice>`).join('')}
          </qti-choice-interaction>
        `);
        const styles = new Map<string, string>();
        const interaction = doc.querySelector('qti-choice-interaction')!;
        const fragment = registry.getAll().find((r) => r.handler.canHandle(interaction))!.handler.transform(interaction, {
          ids: createIdScope('t'),
          itemState,
          styleManager: {
            hasStyle: (id: string) => styles.has(id),
            addStyle: (id: string, text: string) => { if (!styles.has(id)) styles.set(id, text); },
            removeStyle: () => {},
            clearAll: () => {},
          },
          transformChildren: (el: Element) => {
            const frag = document.createDocumentFragment();
            for (const child of Array.from(el.childNodes)) frag.appendChild(child.cloneNode(true));
            return frag;
          },
        } as TransformContext);
        const container = document.createElement('div');
        container.appendChild(fragment);
        return {
          interaction: container.querySelector<HTMLElement>('.cutie-choice-interaction')!,
          fieldset: container.querySelector<HTMLFieldSetElement>('fieldset')!,
          styles,
        };
      };

      /** The column counts a shape's stylesheet steps through, with their container widths and rows */
      const stepsOf = (css: string) => Array.from(
        css.matchAll(/\(width >= ([\d.]+em)\) \{[^{]*\{\s*grid-template-columns: repeat\((\d), minmax\(0, 1fr\)\);(?:\s*grid-auto-flow: column;\s*grid-template-rows: repeat\((\d+), auto\);)?/g),
        ([, width, tracks, rows]) => (rows ? `${tracks}x${rows}@${width}` : `${tracks}@${width}`),
      );

      it('writes a grid per shape: one column, then up to N as the interaction\'s width fits them', () => {
        const { interaction, fieldset, styles } = stacked('qti-orientation-horizontal qti-choices-stacking-3');
        const key = 'cutie-choice-stack--row-3';
        expect(fieldset.classList.contains(key)).toBe(true);
        expect(interaction.classList.contains('cutie-choice-interaction--stacked')).toBe(true);
        const css = styles.get(key)!;
        expect(css).toMatch(new RegExp(`\\.${key} \\{\\s*display: grid;\\s*grid-template-columns: minmax\\(0, 1fr\\);`));
        // 2 columns at 2 * 12em + 0.5em, 3 at 3 * 12em + 2 * 0.5em; "Z" order, the grid's own
        expect(stepsOf(css)).toEqual(['2@24.5em', '3@37em']);
        expect(css).not.toContain('grid-auto-flow');
      });

      it('stacks horizontally ("Z") without an orientation class, as the vocabulary says', () => {
        const { styles } = stacked('qti-choices-stacking-2');
        expect(styles.has('cutie-choice-stack--row-2')).toBe(true);
      });

      it('fills each column down first for vertical stacking ("reverse N"), with the rows each column count needs', () => {
        const { styles } = stacked('qti-orientation-vertical qti-choices-stacking-3', '', 7);
        expect(stepsOf(styles.get('cutie-choice-stack--col-3-7')!)).toEqual(['2x4@24.5em', '3x3@37em']);
      });

      it('writes only the columns a vertical stack uses, and skips a step that adds none', () => {
        // 6 options: 4 columns would hold them in 2 rows, which take 3 columns, as 3 did
        const { styles } = stacked('qti-orientation-vertical qti-choices-stacking-5', '', 6);
        expect(stepsOf(styles.get('cutie-choice-stack--col-5-6')!)).toEqual(['2x3@24.5em', '3x2@37em']);
        // 8 options: 4 columns of 2 rows, then 5 would still take 4
        const eight = stacked('qti-orientation-vertical qti-choices-stacking-5', '', 8).styles;
        expect(stepsOf(eight.get('cutie-choice-stack--col-5-8')!)).toEqual(['2x4@24.5em', '3x3@37em', '4x2@49.5em']);
      });

      it('never has more columns than options', () => {
        const { fieldset, styles } = stacked('qti-orientation-horizontal qti-choices-stacking-5', '', 3);
        expect(fieldset.classList.contains('cutie-choice-stack--row-3')).toBe(true);
        expect(stepsOf(styles.get('cutie-choice-stack--row-3')!)).toEqual(['2@24.5em', '3@37em']);
      });

      it('queries the content\'s space (the item or its layout column), not the interaction\'s own', () => {
        const { styles } = stacked('qti-choices-stacking-3');
        expect(styles.get('cutie-choice-stack--row-3')).toContain('@container cutie-content (width >= 37em)');
        expect(styles.get('cutie-choice-stack--row-3')).not.toContain('contain-intrinsic');
        // The interaction is no size container
        for (const css of styles.values()) expect(css).not.toMatch(/container:|cutie-choice-interaction \(/);
      });

      it('stretches each row to its tallest box, whatever the labels', () => {
        const { styles } = stacked('qti-orientation-vertical qti-choices-stacking-2 qti-labels-lower-alpha');
        expect(styles.get('cutie-choice-stack--col-2-6')).not.toContain('align-items');
      });

      it('shares one stylesheet between interactions of the same shape', () => {
        const first = stacked('qti-orientation-vertical qti-choices-stacking-2');
        const second = stacked('qti-orientation-vertical qti-choices-stacking-2');
        expect([...first.styles.keys()]).toEqual([...second.styles.keys()]);
        expect([...first.styles.keys()]).toEqual(['cutie-choice-interaction', 'cutie-choice-stack', 'cutie-choice-stack--col-2-6']);
        expect(stacked('qti-orientation-vertical qti-choices-stacking-2', '', 5).styles.has('cutie-choice-stack--col-2-5')).toBe(true);
        // A row-order grid doesn't depend on the number of options
        expect(stacked('qti-choices-stacking-2', '', 5).styles.has('cutie-choice-stack--row-2')).toBe(true);
      });

      it('ignores a stacking class outside 1-5', () => {
        expect(stacked('qti-choices-stacking-6').fieldset.classList.contains('cutie-simple-choice-group--stacked')).toBe(false);
      });

      it('sets no grid of its own inline, and leaves stacking-1 a plain list', () => {
        for (const classes of ['qti-orientation-horizontal qti-choices-stacking-3', 'qti-choices-stacking-2', 'qti-choices-stacking-1']) {
          const { fieldset } = stacked(classes);
          expect(fieldset.hasAttribute('style')).toBe(false);
          expect(fieldset.querySelector('legend')!.hasAttribute('style')).toBe(false);
        }
        expect(stacked('qti-choices-stacking-1').fieldset.classList.contains('cutie-simple-choice-group--stacked')).toBe(false);
      });

      it('keeps the choice order in the DOM, whatever the stacking direction', () => {
        for (const classes of ['qti-orientation-horizontal qti-choices-stacking-3', 'qti-orientation-vertical qti-choices-stacking-3']) {
          const { fieldset } = stacked(classes);
          expect(Array.from(fieldset.querySelectorAll('input'), (input) => input.value)).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
        }
      });

      it('reads the orientation attribute for the stacking order', () => {
        const { interaction, styles } = stacked('qti-choices-stacking-2', 'orientation="vertical"');
        expect(interaction.classList.contains('qti-orientation-vertical')).toBe(true);
        expect(styles.has('cutie-choice-stack--col-2-6')).toBe(true);
        expect(stacked('qti-choices-stacking-2', 'orientation="horizontal"').styles.has('cutie-choice-stack--row-2')).toBe(true);
      });

      it('writes no layout stylesheet for an unstacked list or row', () => {
        for (const classes of ['', 'qti-orientation-horizontal', 'qti-input-control-hidden qti-labels-decimal', 'qti-choices-stacking-1']) {
          expect([...stacked(classes).styles.keys()]).toEqual(['cutie-choice-interaction']);
        }
      });
    });

    describe('hidden input control', () => {
      it('forwards qti-input-control-hidden class to container', () => {
        const doc = createQtiDocument(`
          <qti-choice-interaction response-identifier="R1" max-choices="1"
            class="qti-input-control-hidden">
            <qti-simple-choice identifier="A">A</qti-simple-choice>
            <qti-simple-choice identifier="B">B</qti-simple-choice>
          </qti-choice-interaction>
        `);

        const fragment = transformInteraction(doc, itemState);
        const container = document.createElement('div');
        container.appendChild(fragment);

        const interaction = container.querySelector('.cutie-choice-interaction')!;
        expect(interaction.classList.contains('qti-input-control-hidden')).toBe(true);
      });
    });
  });

  describe('over-selection behavior', () => {
    const renderCapped = (attrs = '') => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="2" ${attrs}>
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
          <qti-simple-choice identifier="C">C</qti-simple-choice>
        </qti-choice-interaction>
      `);
      // Connected, so a click fires change (inputs that aren't connected don't)
      const container = document.createElement('div');
      document.body.appendChild(container);
      onTestFinished(() => container.remove());
      container.appendChild(transformInteraction(doc, itemState));
      const inputs = Array.from(container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
      return { container, inputs };
    };

    it('aria-disables unchecked choices, keeping them focusable, once max-choices is reached', () => {
      const { inputs } = renderCapped();

      inputs[0]!.click();
      expect(inputs[2]!.hasAttribute('aria-disabled')).toBe(false);

      inputs[1]!.click();
      expect(inputs[2]!.getAttribute('aria-disabled')).toBe('true');
      expect(inputs[2]!.disabled).toBe(false);
      expect(inputs[0]!.hasAttribute('aria-disabled')).toBe(false);
      expect(inputs[1]!.hasAttribute('aria-disabled')).toBe(false);
    });

    it('describes a refused choice with the reason', () => {
      const { container, inputs } = renderCapped();

      inputs[0]!.click();
      inputs[1]!.click();

      const reasonId = inputs[2]!.getAttribute('aria-describedby')!;
      const reason = container.querySelector(`[id="${reasonId}"]`)!;
      expect(reason.textContent).toBe('The maximum number of choices has been selected.');
    });

    it('writes aria-disabled for read only and the cap together, in any order', () => {
      const { inputs } = renderCapped();
      const disabled = () => inputs.map((input) => input.getAttribute('aria-disabled') === 'true');
      const reasoned = () => inputs.map((input) => (input.getAttribute('aria-describedby') ?? '').includes('max-reason'));

      // Capped, then read only: every input aria-disabled, none for the cap's reason
      inputs[0]!.click();
      inputs[1]!.click();
      expect(disabled()).toEqual([false, false, true]);
      itemState.setInteractionState('readonly');
      expect(disabled()).toEqual([true, true, true]);
      expect(reasoned()).toEqual([false, false, false]);
      // A click on the capped one is refused silently, as any read-only click
      inputs[2]!.click();
      expect(inputs[2]!.checked).toBe(false);

      // Editable again, still capped: only the unchecked one, with its reason
      itemState.setInteractionState('enabled');
      expect(disabled()).toEqual([false, false, true]);
      expect(reasoned()).toEqual([false, false, true]);

      // Read only and not capped: all aria-disabled; then editable, none
      inputs[1]!.click();
      itemState.setInteractionState('readonly');
      expect(disabled()).toEqual([true, true, true]);
      itemState.setInteractionState('enabled');
      expect(disabled()).toEqual([false, false, false]);
    });

    it('refuses a click on a capped choice and shows why in the constraint text', () => {
      const { container, inputs } = renderCapped();
      const constraintEl = container.querySelector('.cutie-constraint-text')!;

      inputs[0]!.click();
      inputs[1]!.click();
      inputs[2]!.click();

      expect(inputs[2]!.checked).toBe(false);
      expect(constraintEl.textContent).toBe('The maximum number of choices has been selected.');
      expect(constraintEl.classList.contains('cutie-constraint-error')).toBe(true);
      expect(itemState.collectAll().valid).toBe(true);
    });

    it('uses data-max-selections-message for a refused choice', () => {
      const { container, inputs } = renderCapped('data-max-selections-message="Pick two at most"');
      const constraintEl = container.querySelector('.cutie-constraint-text')!;

      inputs[0]!.click();
      inputs[1]!.click();
      inputs[2]!.click();

      expect(constraintEl.textContent).toBe('Pick two at most');
      const reason = container.querySelector(`[id="${inputs[2]!.getAttribute('aria-describedby')!}"]`)!;
      expect(reason.textContent).toBe('Pick two at most');
    });

    it('clears the refused notice on the next change, even while the response is invalid', () => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="2" min-choices="2">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
          <qti-simple-choice identifier="C">C</qti-simple-choice>
        </qti-choice-interaction>
      `);
      const container = document.createElement('div');
      document.body.appendChild(container);
      onTestFinished(() => container.remove());
      container.appendChild(transformInteraction(doc, itemState));
      const inputs = container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
      const constraintEl = container.querySelector('.cutie-constraint-text')!;

      inputs[0]!.click();
      inputs[1]!.click();
      inputs[2]!.click();
      expect(constraintEl.textContent).toBe('The maximum number of choices has been selected.');

      // Under min-choices now, but no submit has flagged it
      inputs[1]!.click();
      expect(constraintEl.textContent).toBe('Select 2 choices.');
      expect(constraintEl.classList.contains('cutie-constraint-error')).toBe(false);
    });

    it('frees the capped choices and restores the hint once a choice is unchecked', () => {
      const { container, inputs } = renderCapped();
      const constraintEl = container.querySelector('.cutie-constraint-text')!;

      inputs[0]!.click();
      inputs[1]!.click();
      inputs[2]!.click();
      inputs[1]!.click();

      expect(inputs[2]!.hasAttribute('aria-disabled')).toBe(false);
      expect(inputs[2]!.hasAttribute('aria-describedby')).toBe(false);
      expect(constraintEl.classList.contains('cutie-constraint-error')).toBe(false);
      expect(constraintEl.textContent).toBe('Select up to 2 choices.');
    });

    it('drops aria-disabled while the interaction is disabled, and restores it after', () => {
      const { inputs } = renderCapped();

      inputs[0]!.click();
      inputs[1]!.click();

      itemState.setInteractionState('disabled');
      expect(inputs[2]!.disabled).toBe(true);
      expect(inputs[2]!.hasAttribute('aria-disabled')).toBe(false);

      itemState.setInteractionState('enabled');
      expect(inputs[2]!.getAttribute('aria-disabled')).toBe('true');
    });

    it('caps a choice preselected from the default value', () => {
      const doc = createQtiDocument(`
        <qti-response-declaration identifier="R1" cardinality="multiple" base-type="identifier">
          <qti-default-value><qti-value>A</qti-value><qti-value>B</qti-value></qti-default-value>
        </qti-response-declaration>
        <qti-choice-interaction response-identifier="R1" max-choices="2">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
          <qti-simple-choice identifier="C">C</qti-simple-choice>
        </qti-choice-interaction>
      `);
      const container = document.createElement('div');
      container.appendChild(transformInteraction(doc, itemState));
      const inputs = container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');

      expect(inputs[2]!.getAttribute('aria-disabled')).toBe('true');
    });

    it('shows max error in real-time when over-selecting', () => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="2">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
          <qti-simple-choice identifier="C">C</qti-simple-choice>
        </qti-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const inputs = container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');

      // Select all 3 (exceeds max of 2)
      inputs[0]!.checked = true;
      inputs[1]!.checked = true;
      inputs[2]!.checked = true;
      inputs[2]!.dispatchEvent(new Event('change', { bubbles: true }));

      const fieldset = container.querySelector('fieldset')!;
      expect(fieldset.getAttribute('aria-invalid')).toBe('true');

      const constraintEl = container.querySelector('.cutie-constraint-text')!;
      expect(constraintEl.classList.contains('cutie-constraint-error')).toBe(true);
    });

    it('clears error and restores hint text when over-selection is corrected', () => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="2"
          data-max-selections-message="Too many!">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
          <qti-simple-choice identifier="C">C</qti-simple-choice>
        </qti-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const inputs = container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
      const constraintEl = container.querySelector('.cutie-constraint-text')!;

      // Over-select (3 checked, max is 2)
      inputs[0]!.checked = true;
      inputs[1]!.checked = true;
      inputs[2]!.checked = true;
      inputs[2]!.dispatchEvent(new Event('change', { bubbles: true }));
      expect(constraintEl.textContent).toBe('Too many!');

      // Deselect one to go back to valid
      inputs[2]!.checked = false;
      inputs[2]!.dispatchEvent(new Event('change', { bubbles: true }));

      expect(constraintEl.classList.contains('cutie-constraint-error')).toBe(false);
      expect(constraintEl.textContent).toBe('Select up to 2 choices.');
    });

    it('shows correct custom message based on violation type', () => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="3" min-choices="2"
          data-min-selections-message="Need more"
          data-max-selections-message="Too many">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
          <qti-simple-choice identifier="C">C</qti-simple-choice>
          <qti-simple-choice identifier="D">D</qti-simple-choice>
        </qti-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const inputs = container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
      const constraintEl = container.querySelector('.cutie-constraint-text')!;

      // Min violation: select 1 (below min of 2), trigger via accessor
      inputs[0]!.checked = true;
      itemState.collectAll();
      expect(constraintEl.textContent).toBe('Need more');

      // Fix to valid: select 2
      inputs[1]!.checked = true;
      inputs[1]!.dispatchEvent(new Event('change', { bubbles: true }));
      expect(constraintEl.textContent).toBe('Select between 2 and 3 choices.');

      // Max violation: select all 4 (exceeds max of 3)
      inputs[2]!.checked = true;
      inputs[3]!.checked = true;
      inputs[3]!.dispatchEvent(new Event('change', { bubbles: true }));
      expect(constraintEl.textContent).toBe('Too many');
    });

    it('uses auto-generated hint text in error style when no custom messages set', () => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="2" min-choices="1">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
          <qti-simple-choice identifier="C">C</qti-simple-choice>
        </qti-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const inputs = container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
      const constraintEl = container.querySelector('.cutie-constraint-text')!;

      // Over-select: 3 checked, max is 2 — no custom message, should show hint in error style
      inputs[0]!.checked = true;
      inputs[1]!.checked = true;
      inputs[2]!.checked = true;
      inputs[2]!.dispatchEvent(new Event('change', { bubbles: true }));

      expect(constraintEl.classList.contains('cutie-constraint-error')).toBe(true);
      expect(constraintEl.textContent).toBe('Select between 1 and 2 choices.');
    });

    it('returns invalid when over-selecting via accessor', () => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="2">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
          <qti-simple-choice identifier="C">C</qti-simple-choice>
        </qti-choice-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const inputs = container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
      inputs[0]!.checked = true;
      inputs[1]!.checked = true;
      inputs[2]!.checked = true;

      const result = itemState.collectAll();
      expect(result.valid).toBe(false);
      expect(result.invalidCount).toBe(1);
    });
  });

  describe('clicking the choice', () => {
    const render = (wrapperAttrs = '') => {
      const doc = createQtiDocument(`
        <qti-choice-interaction response-identifier="R1" max-choices="1">
          <qti-simple-choice identifier="A"><p>Alpha <a href="#more">more</a></p></qti-simple-choice>
          <qti-simple-choice identifier="B"><p>Beta</p></qti-simple-choice>
        </qti-choice-interaction>
      `);
      const host = document.createElement('div');
      host.innerHTML = `<div ${wrapperAttrs}></div>`;
      document.body.appendChild(host);
      onTestFinished(() => host.remove());
      host.firstElementChild!.appendChild(transformInteraction(doc, itemState));
      const inputs = Array.from(host.querySelectorAll<HTMLInputElement>('input[type="radio"]'));
      const texts = Array.from(host.querySelectorAll<HTMLElement>('.cutie-simple-choice-text p'));
      return { host, inputs, texts };
    };

    it('selects the choice when its text is clicked, as a label would', () => {
      const { inputs, texts } = render();
      texts[1]!.click();
      expect(inputs[1]!.checked).toBe(true);
    });

    it('selects the choice when the item sits inside a focusable host wrapper', () => {
      const { inputs, texts } = render('tabindex="-1" role="group"');
      texts[1]!.click();
      expect(inputs[1]!.checked).toBe(true);
    });

    it('leaves interactive content in the choice text to itself', () => {
      const { host, inputs } = render();
      const link = host.querySelector<HTMLAnchorElement>('a[href]')!;
      link.addEventListener('click', (event) => event.preventDefault());
      link.click();
      expect(inputs[0]!.checked).toBe(false);
    });
  });
});

describe('choiceInteraction evaluation', () => {
  let itemState: ItemStateImpl;

  beforeEach(() => {
    itemState = new ItemStateImpl();
  });

  /**
   * @param grades - Core's grade stamp on each choice the learner chose, as
   *   core sends it (see cutie-core's markKeyGrades)
   */
  function render(
    interactionAttrs: string,
    declaration: string,
    maxChoices = '1',
    prompt = '',
    grades: Record<string, 'match' | 'partial' | 'mismatch'> = {},
  ): HTMLElement {
    const stamp = (id: string) => (grades[id] ? ` data-cutie-key-${grades[id]}=""` : '');
    const doc = createQtiDocument(`
      <qti-response-declaration identifier="R1" cardinality="${maxChoices === '1' ? 'single' : 'multiple'}" base-type="identifier">
        ${declaration}
      </qti-response-declaration>
      <qti-choice-interaction response-identifier="R1" max-choices="${maxChoices}" ${interactionAttrs}>
        ${prompt}
        <qti-simple-choice identifier="A"${stamp('A')}>Alpha</qti-simple-choice>
        <qti-simple-choice identifier="B"${stamp('B')}>Beta</qti-simple-choice>
        <qti-simple-choice identifier="C"${stamp('C')}>Gamma</qti-simple-choice>
      </qti-choice-interaction>
    `);
    const container = document.createElement('div');
    container.appendChild(transformInteraction(doc, itemState));
    return container;
  }

  const reviewOf = (container: HTMLElement, value: string) =>
    container.querySelector(`input[value="${value}"]`)!.closest<HTMLElement>('.cutie-simple-choice')!;
  const markOf = (container: HTMLElement, value: string) =>
    reviewOf(container, value).querySelector('.cutie-answer-mark')?.textContent ?? '';
  const stateOf = (container: HTMLElement, value: string) => reviewOf(container, value).dataset.cutieAnswer;
  const description = (container: HTMLElement, value: string) => {
    const input = container.querySelector(`input[value="${value}"]`)!;
    return (input.getAttribute('aria-describedby') ?? '').split(' ')
      .map((id) => container.querySelector(`[id="${id}"]`)?.textContent ?? '')
      .join(' ');
  };

  describe('choice markup (a block container, the same in every state)', () => {
    const FEEDBACK_ITEM = `
      <qti-response-declaration identifier="R1" cardinality="single" base-type="identifier">
        <qti-default-value><qti-value>B</qti-value></qti-default-value>
        %CORRECT%
      </qti-response-declaration>
      <qti-choice-interaction response-identifier="R1" max-choices="1">
        <qti-simple-choice identifier="A"><p>Alpha</p><qti-feedback-block outcome-identifier="R1" identifier="A" show-hide="show"><p>Because.</p></qti-feedback-block></qti-simple-choice>
        <qti-simple-choice identifier="B"><p>Beta</p></qti-simple-choice>
      </qti-choice-interaction>`;
    const renderFeedbackItem = (correct = '') => {
      const container = document.createElement('div');
      container.appendChild(transformInteraction(createQtiDocument(FEEDBACK_ITEM.replace('%CORRECT%', correct)), itemState));
      document.body.appendChild(container);
      return container;
    };
    const accessibleName = (input: Element) =>
      (input.getAttribute('aria-labelledby') ?? '').split(' ')
        .map((id) => document.getElementById(id)?.textContent ?? '').join(' ').trim();
    const shape = (container: HTMLElement) => Array.from(container.querySelectorAll('.cutie-simple-choice'))
      .map((box) => Array.from(box.children)
        .filter((child) => !child.classList.contains('cutie-answer-mark'))
        .map((child) => child.tagName + '.' + (child.className.split(' ')[0] ?? '')).join(' '));

    afterEach(() => document.body.replaceChildren());

    it('names the input by its label and the whole choice content, its feedback included, left where the author put it', () => {
      const container = renderFeedbackItem();
      const input = container.querySelector('input[value="A"]')!;
      expect(input.getAttribute('aria-labelledby')).toBe(`${input.id}:prefix ${input.id}:text`);
      expect(accessibleName(input).replace(/\s+/g, ' ')).toBe('AlphaBecause.');
      expect(container.querySelector('label')).toBeNull();
      const feedback = container.querySelector('.cutie-simple-choice-text > :is(.cutie-feedback-block, qti-feedback-block)');
      expect(feedback).not.toBeNull();
      expect(feedback!.textContent).toContain('Because.');
      expect(container.querySelector('.cutie-simple-choice > :is(.cutie-feedback-block, qti-feedback-block)')).toBeNull();
    });

    it('names the input by feedback nested anywhere in the choice text too, moving nothing', () => {
      const doc = createQtiDocument(`
        <qti-response-declaration identifier="R1" cardinality="single" base-type="identifier"/>
        <qti-choice-interaction response-identifier="R1" max-choices="1">
          <qti-simple-choice identifier="A">False <qti-feedback-inline outcome-identifier="R1" identifier="A" show-hide="show">Incorrect. Consider…</qti-feedback-inline></qti-simple-choice>
          <qti-simple-choice identifier="B"><p>True <em>enough</em> <qti-feedback-inline outcome-identifier="R1" identifier="B" show-hide="show">Right.</qti-feedback-inline> today</p></qti-simple-choice>
        </qti-choice-interaction>`);
      const container = document.createElement('div');
      container.appendChild(transformInteraction(doc, itemState));
      document.body.appendChild(container);
      const nameOf = (value: string) => accessibleName(container.querySelector(`input[value="${value}"]`)!).replace(/\s+/g, ' ');
      expect(nameOf('A')).toBe('False Incorrect. Consider…');
      expect(nameOf('B')).toBe('True enough Right. today');
      for (const value of ['A', 'B']) {
        const input = container.querySelector(`input[value="${value}"]`)!;
        expect(input.getAttribute('aria-labelledby')).toBe(`${input.id}:prefix ${input.id}:text`);
      }
      // Nothing moved: the inline feedback is still drawn in the text
      expect(container.querySelector('input[value="A"] ~ .cutie-simple-choice-content .cutie-feedback-inline, input[value="A"] ~ .cutie-simple-choice-content qti-feedback-inline')).not.toBeNull();
    });

    it('names the input by its choice label too ("A. Alpha"), as a label around it did', () => {
      const doc = createQtiDocument(`
        <qti-response-declaration identifier="R1" cardinality="single" base-type="identifier"/>
        <qti-choice-interaction response-identifier="R1" max-choices="1" class="qti-labels-upper-alpha qti-labels-suffix-period">
          <qti-simple-choice identifier="A">Alpha</qti-simple-choice>
        </qti-choice-interaction>`);
      const container = document.createElement('div');
      container.appendChild(transformInteraction(doc, itemState));
      document.body.appendChild(container);
      const input = container.querySelector('input')!;
      const [prefixId, ...rest] = input.getAttribute('aria-labelledby')!.split(' ');
      // The label is real text in the prefix element, first in the name
      expect(container.querySelector(`[id="${prefixId}"]`)!.classList.contains('cutie-simple-choice-prefix')).toBe(true);
      expect(rest).toEqual([input.id + ':text']);
      expect(accessibleName(input)).toBe('A. Alpha');
    });

    it('numbers choice labels in order, with each suffix', () => {
      const labels = (classes: string) => {
        const doc = createQtiDocument(`
          <qti-response-declaration identifier="R1" cardinality="single" base-type="identifier"/>
          <qti-choice-interaction response-identifier="R1" max-choices="1" class="${classes}">
            <qti-simple-choice identifier="A">a</qti-simple-choice>
            <qti-simple-choice identifier="B">b</qti-simple-choice>
            <qti-simple-choice identifier="C">c</qti-simple-choice>
          </qti-choice-interaction>`);
        const container = document.createElement('div');
        container.appendChild(transformInteraction(doc, itemState));
        return Array.from(container.querySelectorAll('.cutie-simple-choice-prefix')).map((p) => p.textContent);
      };
      expect(labels('qti-labels-decimal')).toEqual(['1', '2', '3']);
      expect(labels('qti-labels-lower-alpha qti-labels-suffix-parenthesis')).toEqual(['a)', 'b)', 'c)']);
      expect(labels('qti-labels-upper-alpha qti-labels-suffix-period')).toEqual(['A.', 'B.', 'C.']);
      expect(labels('')).toEqual(['', '', '']);
    });

    it('puts no block content inside a label or a span', () => {
      const container = renderFeedbackItem();
      const blocks = 'p, div, ul, ol, table, qti-feedback-block';
      expect(container.querySelectorAll(`.cutie-choice-interaction label :is(${blocks}), .cutie-choice-interaction span :is(${blocks})`)).toHaveLength(0);
      for (const box of container.querySelectorAll('.cutie-simple-choice')) expect(box.tagName).toBe('DIV');
    });

    it('selects a choice when anything on it is clicked, not only the input', () => {
      const container = renderFeedbackItem();
      const input = container.querySelector<HTMLInputElement>('input[value="A"]')!;
      container.querySelector<HTMLElement>('input[value="A"] ~ .cutie-simple-choice-content p')!.click();
      expect(input.checked).toBe(true);
      container.querySelector<HTMLElement>('input[value="B"]')!.closest<HTMLElement>('.cutie-simple-choice')!.click();
      expect(container.querySelector<HTMLInputElement>('input[value="B"]')!.checked).toBe(true);
      expect(input.checked).toBe(false);
    });

    it('keeps the same structure before and after submission: answers only add the mark', () => {
      const container = renderFeedbackItem();
      const before = shape(container);
      // The prefix, the input and the content, whose text holds the feedback, in every state
      expect(before).toEqual(['SPAN.cutie-simple-choice-prefix INPUT. DIV.cutie-simple-choice-content', 'SPAN.cutie-simple-choice-prefix INPUT. DIV.cutie-simple-choice-content']);
      const content = (root: Element) => Array.from(root.querySelectorAll('.cutie-simple-choice-content'))
        .map((element) => Array.from(element.children).filter((child) => !child.classList.contains('cutie-answer-mark'))
          .map((child) => child.className).join(' '));
      expect(content(container)).toEqual(['cutie-simple-choice-text', 'cutie-simple-choice-text']);
      expect(container.querySelector('.cutie-simple-choice-text > :is(.cutie-feedback-block, qti-feedback-block)')).not.toBeNull();
      document.body.replaceChildren();
      const after = renderFeedbackItem('<qti-correct-response><qti-value>A</qti-value></qti-correct-response>');
      expect(shape(after)).toEqual(before);
      expect(content(after)).toEqual(['cutie-simple-choice-text', 'cutie-simple-choice-text']);
      expect(after.querySelector('.cutie-simple-choice-text > :is(.cutie-feedback-block, qti-feedback-block)')).not.toBeNull();
      // The mark is the one addition: first in the content (read first, drawn last), next to the text
      expect(after.querySelectorAll('.cutie-simple-choice-content > .cutie-answer-mark:first-child')).toHaveLength(1);
    });
  });

  it('renders nothing when there is no correct response', () => {
    const container = render('', '<qti-default-value><qti-value>B</qti-value></qti-default-value>');
    expect(container.querySelector('.cutie-answer-mark')).toBeNull();
    expect(container.querySelector('.cutie-choice-interaction--answers-shown')).toBeNull();
  });

  it('puts a choice\'s mark first in its content, next to its text (its explanation inside), outside the input\'s name', () => {
    const doc = createQtiDocument(`
      <qti-response-declaration identifier="R1" cardinality="single" base-type="identifier">
        <qti-default-value><qti-value>B</qti-value></qti-default-value>
        <qti-correct-response><qti-value>A</qti-value></qti-correct-response>
      </qti-response-declaration>
      <qti-choice-interaction response-identifier="R1" max-choices="1">
        <qti-simple-choice identifier="A">Alpha<qti-feedback-block outcome-identifier="R1" identifier="A" show-hide="show">Because.</qti-feedback-block></qti-simple-choice>
        <qti-simple-choice identifier="B">Beta</qti-simple-choice>
      </qti-choice-interaction>
    `);
    const container = document.createElement('div');
    container.appendChild(transformInteraction(doc, itemState));
    const review = reviewOf(container, 'A');
    const content = review.querySelector(':scope > .cutie-simple-choice-content')!;
    const text = content.querySelector(':scope > .cutie-simple-choice-text')!;
    expect(text.querySelector(':scope > :is(.cutie-feedback-block, qti-feedback-block)')).not.toBeNull();
    const mark = content.querySelector(':scope > .cutie-answer-mark')!;
    expect(mark.nextElementSibling).toBe(text);
    // The input is named by the text alone, never the mark
    const input = review.querySelector('input')!;
    expect(input.getAttribute('aria-labelledby')).toBe(`${input.id}:prefix ${text.id}`);
    expect(text.contains(mark)).toBe(false);
  });

  it('puts each choice\'s mark in its box beside its text, outside its name, in the tree and describing its input', () => {
    const container = render(
      '',
      `<qti-default-value><qti-value>A</qti-value></qti-default-value>
       <qti-correct-response><qti-value>A</qti-value></qti-correct-response>`,
      '1',
      '',
      { A: 'match' },
    );
    const review = reviewOf(container, 'A');
    // The mark leads the choice's content, beside its text (drawn at the end of its first line)
    const mark = review.querySelector(':scope > .cutie-simple-choice-content > .cutie-answer-mark')!;
    expect(mark.nextElementSibling!.classList.contains('cutie-simple-choice-text')).toBe(true);
    expect(mark.closest('label')).toBeNull();
    expect(mark.hasAttribute('aria-hidden')).toBe(false);
    expect(review.querySelector('.cutie-simple-choice-text')!.textContent).toBe('Alpha');
    expect(markOf(container, 'A')).toBe('Correct.');
    expect(description(container, 'A')).toBe('Correct.');
    expect(stateOf(container, 'A')).toBe('yours-correct');
    // The grade's icon and words, never the key's label
    expect(review.querySelector('.cutie-answer-grade--correct svg')).not.toBeNull();
  });

  it('grades a pick core grades partially correct or incorrect, in words beside the icon', () => {
    const container = render(
      '',
      `<qti-default-value><qti-value>A</qti-value><qti-value>B</qti-value></qti-default-value>
       <qti-correct-response><qti-value>C</qti-value></qti-correct-response>`,
      '3',
      '',
      { A: 'partial', B: 'mismatch' },
    );
    expect([markOf(container, 'A'), markOf(container, 'B'), markOf(container, 'C')])
      .toEqual(['Partially correct.', 'Incorrect.', 'Correct answer.']);
    expect(['A', 'B', 'C'].map((value) => stateOf(container, value))).toEqual(['yours-partial', 'yours-incorrect', 'missed']);
    expect(description(container, 'B')).toBe('Incorrect.');
    expect(reviewOf(container, 'A').querySelector('.cutie-answer-grade--partial svg')).not.toBeNull();
    expect(reviewOf(container, 'B').querySelector('.cutie-answer-grade--incorrect svg')).not.toBeNull();
    // A missed answer is never judged: no icon
    expect(reviewOf(container, 'C').querySelector('svg')).toBeNull();
  });

  it('marks a missed correct choice, and gives a pick core didn\'t grade its state with no words', () => {
    const container = render(
      '',
      `<qti-default-value><qti-value>B</qti-value></qti-default-value>
       <qti-correct-response><qti-value>A</qti-value></qti-correct-response>`,
    );
    expect(stateOf(container, 'A')).toBe('missed');
    expect(markOf(container, 'A')).toBe('Correct answer.');
    expect(stateOf(container, 'B')).toBe('yours');
    expect(reviewOf(container, 'B').querySelector('.cutie-answer-mark')).toBeNull();
    // Checked says it's the learner's: no description pointing at nothing
    expect(container.querySelector('input[value="B"]')!.hasAttribute('aria-describedby')).toBe(false);
    // Gamma is neither: no mark, no description
    expect(stateOf(container, 'C')).toBeUndefined();
    expect(container.querySelector('input[value="C"]')!.hasAttribute('aria-describedby')).toBe(false);
    // Without core's grade the client judges nothing, whatever the correct response says
    expect(container.textContent).not.toMatch(/incorrect/i);
  });

  it('shows each state for multiple cardinality', () => {
    const container = render(
      '',
      `<qti-default-value><qti-value>A</qti-value><qti-value>B</qti-value></qti-default-value>
       <qti-correct-response><qti-value>A</qti-value><qti-value>C</qti-value></qti-correct-response>`,
      '3',
      '',
      { A: 'match', B: 'mismatch' },
    );
    expect(['A', 'B', 'C'].map((value) => stateOf(container, value))).toEqual(['yours-correct', 'yours-incorrect', 'missed']);
    // Once final, the chosen treatment is on the review boxes of the checked choices
    itemState.setInteractionState('readonly');
    expect(['A', 'B', 'C'].map((value) => reviewOf(container, value).classList.contains('cutie-simple-choice--chosen')))
      .toEqual([true, true, false]);
    expect(container.querySelector('.cutie-choice-interaction--answers-shown')).not.toBeNull();
  });

  describe('core\'s stamps', () => {
    /* The correct response gives A; the key also credits B */
    const render = (keyAnswer: string | null) => {
      const doc = createQtiDocument(`
        <qti-response-declaration identifier="R1" cardinality="multiple" base-type="identifier">
          <qti-default-value><qti-value>B</qti-value></qti-default-value>
          <qti-correct-response><qti-value>A</qti-value></qti-correct-response>
        </qti-response-declaration>
        <qti-choice-interaction response-identifier="R1" max-choices="3"${keyAnswer === null ? '' : ` data-cutie-key-answer="${keyAnswer}"`}>
          <qti-simple-choice identifier="A">Alpha</qti-simple-choice>
          <qti-simple-choice identifier="B" data-cutie-key-match="">Beta</qti-simple-choice>
          <qti-simple-choice identifier="C">Gamma</qti-simple-choice>
        </qti-choice-interaction>
      `);
      const container = document.createElement('div');
      container.appendChild(transformInteraction(doc, itemState));
      return container;
    };

    it('marks a choice core grades correct as any correct answer', () => {
      const container = render('');
      expect(markOf(container, 'B')).toBe('Correct.');
      expect(stateOf(container, 'B')).toBe('yours-correct');
    });

    it('shows as missed only the choices core shows as missing', () => {
      // B stands in for A: nothing is missing
      expect(stateOf(render(''), 'A')).toBeUndefined();
      expect(stateOf(render('C'), 'C')).toBe('missed');
      expect(stateOf(render('C'), 'A')).toBeUndefined();
    });

    it('shows the correct response as missed without core\'s pick', () => {
      expect(stateOf(render(null), 'A')).toBe('missed');
    });
  });

  it('marks nothing without a correct response', () => {
    const container = render(
      '',
      '<qti-default-value><qti-value>B</qti-value></qti-default-value>',
    );
    expect(container.querySelector('[data-cutie-answer]')).toBeNull();
  });
});

describe('choiceInteraction read only', () => {
  let itemState: ItemStateImpl;

  beforeEach(() => {
    itemState = new ItemStateImpl();
  });

  function render(maxChoices: string, hint = 'min-choices="1"'): HTMLElement {
    const doc = createQtiDocument(`
      <qti-response-declaration identifier="R1" cardinality="${maxChoices === '1' ? 'single' : 'multiple'}" base-type="identifier">
        <qti-default-value><qti-value>A</qti-value></qti-default-value>
      </qti-response-declaration>
      <qti-choice-interaction response-identifier="R1" max-choices="${maxChoices}" ${hint}>
        <qti-simple-choice identifier="A">Alpha</qti-simple-choice>
        <qti-simple-choice identifier="B">Beta</qti-simple-choice>
      </qti-choice-interaction>
    `);
    const container = document.createElement('div');
    container.appendChild(transformInteraction(doc, itemState));
    return container;
  }

  const input = (container: HTMLElement, value: string) =>
    container.querySelector<HTMLInputElement>(`input[value="${value}"]`)!;

  it('keeps the inputs enabled but aria-disabled, and refuses every change', () => {
    for (const maxChoices of ['1', '2']) {
      itemState = new ItemStateImpl();
      const container = render(maxChoices);
      itemState.setInteractionState('readonly');
      expect(input(container, 'A').disabled).toBe(false);
      expect(input(container, 'A').getAttribute('aria-disabled')).toBe('true');
      input(container, 'B').click();
      input(container, 'A').click();
      expect(input(container, 'A').checked).toBe(true);
      expect(input(container, 'B').checked).toBe(false);
      expect(container.querySelector('.cutie-choice-interaction--readonly')).not.toBeNull();
    }
  });

  it('natively disables the inputs while a submission is pending, and restores them', () => {
    const container = render('2');
    itemState.setInteractionState('disabled');
    expect(input(container, 'A').disabled).toBe(true);
    itemState.setInteractionState('readonly');
    itemState.setInteractionState('enabled');
    expect(input(container, 'A').disabled).toBe(false);
    expect(input(container, 'A').hasAttribute('aria-disabled')).toBe(false);
    input(container, 'B').click();
    expect(input(container, 'B').checked).toBe(true);
  });

  it('marks the chosen box once final, without answers shown and with hidden inputs, and clears it when editable', () => {
    const container = render('2', 'class="qti-input-control-hidden"');
    const box = (value: string) => input(container, value).closest('.cutie-simple-choice')!;
    expect(box('A').classList.contains('cutie-simple-choice--chosen')).toBe(false);
    itemState.setInteractionState('readonly');
    // Chosen is a fact about the response, not about the key: no correct response here
    expect(box('A').classList.contains('cutie-simple-choice--chosen')).toBe(true);
    expect(box('B').classList.contains('cutie-simple-choice--chosen')).toBe(false);
    itemState.setInteractionState('enabled');
    expect(box('A').classList.contains('cutie-simple-choice--chosen')).toBe(false);
  });

  it('keeps the constraint hint while read only, still describing the group', () => {
    const container = render('2');
    const hint = container.querySelector<HTMLElement>('.cutie-constraint-text')!;
    const fieldset = container.querySelector('fieldset')!;
    itemState.setInteractionState('readonly');
    expect(hint.hidden).toBe(false);
    expect(hint.classList.contains('cutie-constraint-error')).toBe(false);
    expect(fieldset.getAttribute('aria-describedby')).toContain(hint.id);
  });
});


