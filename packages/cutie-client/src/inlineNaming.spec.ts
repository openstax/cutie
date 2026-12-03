/* spell-checker: ignore hottext */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type MountedItem, mountItem } from './mountItem.js';
import type { InteractionState } from './transformer/types.js';

/**
 * How inline controls are named: by the sentence around them, with a hidden
 * "blank" where the control sits, the same in every state and whatever the
 * control holds (the learner's answer is its value, or a gap's description).
 */
describe('inline control names', () => {
  let container: HTMLElement;
  let mounted: MountedItem | undefined;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    mounted?.unmount();
    mounted = undefined;
    container.remove();
  });

  /** An element's accessible name from aria-labelledby (or aria-label), as a browser computes it */
  const nameOf = (element: Element): string => {
    const ids = element.getAttribute('aria-labelledby');
    if (!ids) return element.getAttribute('aria-label') ?? '';
    return ids.split(/\s+/)
      .map((id) => container.querySelector(`[id="${id}"]`)?.textContent ?? '')
      .join(' ').replace(/⁠/g, '').replace(/\s+/g, ' ').trim();
  };

  /** The element that takes focus for an inline control in the current state */
  const controls = (): Record<'text' | 'choice' | 'gap', HTMLElement> => {
    const shown = (element: HTMLElement | null) => (element && !element.hidden ? element : null);
    const input = container.querySelector<HTMLInputElement>('input.cutie-text-entry-interaction')!;
    const select = container.querySelector<HTMLSelectElement>('select.cutie-inline-choice-interaction')!;
    const boxOf = (control: Element) => container.querySelector<HTMLElement>(`[id="${control.getAttribute('data-cutie-value-box')}"]`);
    return {
      text: shown(input) ?? boxOf(input)!,
      choice: shown(select) ?? boxOf(select)!,
      gap: container.querySelector<HTMLElement>('.cutie-gap')!,
    };
  };

  const item = (options: { filled: boolean; finished: boolean }) => {
    const declaration = (identifier: string, cardinality: string, baseType: string, value: string, correct: string) => `
      <qti-response-declaration identifier="${identifier}" cardinality="${cardinality}" base-type="${baseType}">
        ${options.filled ? `<qti-default-value><qti-value>${value}</qti-value></qti-default-value>` : ''}
        ${options.finished ? `<qti-correct-response><qti-value>${correct}</qti-value></qti-correct-response>` : ''}
      </qti-response-declaration>`;
    return `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="item" title="Item">
  ${declaration('T', 'single', 'string', 'carbon', 'hydrogen')}
  ${declaration('D', 'single', 'identifier', 'LYON', 'PARIS')}
  ${declaration('G', 'multiple', 'directedPair', 'W1 G1', 'W2 G1')}
  <qti-item-body${options.finished ? ' data-cutie-evaluation="incorrect"' : ''}>
    <p>Water has two atoms of <qti-text-entry-interaction response-identifier="T"/> per molecule.</p>
    <p>France's capital is <qti-inline-choice-interaction response-identifier="D"><qti-inline-choice identifier="LYON">Lyon</qti-inline-choice><qti-inline-choice identifier="PARIS">Paris</qti-inline-choice></qti-inline-choice-interaction> today.</p>
    <qti-gap-match-interaction response-identifier="G">
      <qti-gap-text identifier="W1" match-max="1">one</qti-gap-text>
      <qti-gap-text identifier="W2" match-max="1">two</qti-gap-text>
      <p>A bicycle has <qti-gap identifier="G1"/> wheels.</p>
    </qti-gap-match-interaction>
  </qti-item-body>
</qti-assessment-item>`;
  };

  const EXPECTED = {
    text: 'Water has two atoms of blank per molecule.',
    choice: 'France\'s capital is blank today.',
    gap: 'A bicycle has blank wheels.',
  };

  it('names each inline control the same while answering and once final, empty or filled, with "blank" where it sits', () => {
    const states: [boolean, boolean, InteractionState][] = [
      [false, false, 'enabled'], [true, false, 'enabled'], [false, true, 'readonly'], [true, true, 'readonly'],
    ];
    for (const [filled, finished, interactionState] of states) {
      mounted = mountItem(container, item({ filled, finished }), { interactionState });
      const found = controls();
      for (const kind of ['text', 'choice', 'gap'] as const) {
        expect(nameOf(found[kind]), `${kind} ${filled ? 'filled' : 'empty'} ${interactionState}`).toBe(EXPECTED[kind]);
      }
      mounted.unmount();
      mounted = undefined;
    }
  });

  it('keeps the learner\'s value and every mark out of every name, exposing the value apart from it', () => {
    mounted = mountItem(container, item({ filled: true, finished: true }), { interactionState: 'readonly' });
    const found = controls();
    for (const element of Object.values(found)) {
      expect(nameOf(element)).not.toMatch(/carbon|Lyon|one|Correct/);
    }
    // The value: a text entry's and a drop-down's own text, in their roles; a gap's description
    expect(found.text.getAttribute('role')).toBe('textbox');
    expect(found.text.textContent).toBe('carbon');
    expect(found.choice.getAttribute('role')).toBe('combobox');
    expect(found.choice.getAttribute('aria-readonly')).toBe('true');
    expect(found.choice.getAttribute('aria-disabled')).toBe('true');
    expect(found.choice.tabIndex).toBe(0);
    expect(found.choice.textContent).toBe('Lyon');
    const description = (found.gap.getAttribute('aria-describedby') ?? '').split(/\s+/)
      .map((id) => container.querySelector(`[id="${id}"]`)?.textContent ?? '');
    expect(description[0]).toBe('one.');
    // Finished, a gap no longer says how to move its choice
    expect(description.join(' ')).not.toContain('Drag');
  });

  it('describes a filled gap with how to move its choice only while answering', () => {
    mounted = mountItem(container, item({ filled: true, finished: false }));
    const gap = controls().gap;
    const description = (gap.getAttribute('aria-describedby') ?? '').split(/\s+/)
      .map((id) => container.querySelector(`[id="${id}"]`)?.textContent ?? '');
    expect(description).toEqual(['one.', 'Drag or click to move.']);
    expect(gap.hasAttribute('aria-label')).toBe(false);
  });

  it('keeps each blank\'s name within its own sentence once final', () => {
    mounted = mountItem(container, `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="item" title="Item">
  <qti-response-declaration identifier="A" cardinality="single" base-type="string">
    <qti-default-value><qti-value>x</qti-value></qti-default-value>
    <qti-correct-response><qti-value>1776</qti-value></qti-correct-response>
  </qti-response-declaration>
  <qti-response-declaration identifier="B" cardinality="single" base-type="string">
    <qti-correct-response><qti-value>Philadelphia</qti-value></qti-correct-response>
  </qti-response-declaration>
  <qti-item-body data-cutie-evaluation="incorrect">
    <p>It was signed in <qti-text-entry-interaction response-identifier="A"/>. It was adopted in <qti-text-entry-interaction response-identifier="B"/>, Pennsylvania.</p>
  </qti-item-body>
</qti-assessment-item>`, { interactionState: 'readonly' });
    const [first, second] = Array.from(container.querySelectorAll<HTMLElement>('.cutie-inline-value'));
    expect(nameOf(first!)).toBe('It was signed in blank .');
    expect(nameOf(second!)).toBe('It was adopted in blank , Pennsylvania.');
  });
});

describe('the disabled state', () => {
  let container: HTMLElement;
  let mounted: MountedItem | undefined;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    mounted?.unmount();
    container.remove();
  });

  /** One of every interaction type, answered */
  const ITEM = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="item" title="Item">
  <qti-response-declaration identifier="C" cardinality="multiple" base-type="identifier"><qti-default-value><qti-value>A</qti-value></qti-default-value></qti-response-declaration>
  <qti-response-declaration identifier="T" cardinality="single" base-type="string"><qti-default-value><qti-value>carbon</qti-value></qti-default-value></qti-response-declaration>
  <qti-response-declaration identifier="D" cardinality="single" base-type="identifier"><qti-default-value><qti-value>LYON</qti-value></qti-default-value></qti-response-declaration>
  <qti-response-declaration identifier="G" cardinality="multiple" base-type="directedPair"><qti-default-value><qti-value>W1 G1</qti-value></qti-default-value></qti-response-declaration>
  <qti-response-declaration identifier="H" cardinality="multiple" base-type="identifier"><qti-default-value><qti-value>H1</qti-value></qti-default-value></qti-response-declaration>
  <qti-response-declaration identifier="M" cardinality="multiple" base-type="directedPair"><qti-default-value><qti-value>S1 T1</qti-value></qti-default-value></qti-response-declaration>
  <qti-response-declaration identifier="K" cardinality="multiple" base-type="directedPair"><qti-default-value><qti-value>S1 T1</qti-value></qti-default-value></qti-response-declaration>
  <qti-response-declaration identifier="E" cardinality="single" base-type="string"><qti-default-value><qti-value>words</qti-value></qti-default-value></qti-response-declaration>
  <qti-item-body>
    <qti-choice-interaction response-identifier="C" max-choices="2">
      <qti-simple-choice identifier="A">Alpha</qti-simple-choice>
      <qti-simple-choice identifier="B">Beta</qti-simple-choice>
    </qti-choice-interaction>
    <p>Water is <qti-text-entry-interaction response-identifier="T"/>. France's capital is <qti-inline-choice-interaction response-identifier="D"><qti-inline-choice identifier="LYON">Lyon</qti-inline-choice><qti-inline-choice identifier="PARIS">Paris</qti-inline-choice></qti-inline-choice-interaction>.</p>
    <qti-gap-match-interaction response-identifier="G">
      <qti-gap-text identifier="W1" match-max="1">one</qti-gap-text>
      <qti-gap-text identifier="W2" match-max="1">two</qti-gap-text>
      <p>Fill <qti-gap identifier="G1"/> and <qti-gap identifier="G2"/>.</p>
    </qti-gap-match-interaction>
    <qti-hottext-interaction response-identifier="H" max-choices="2">
      <p><qti-hottext identifier="H1">first</qti-hottext> and <qti-hottext identifier="H2">second</qti-hottext>.</p>
    </qti-hottext-interaction>
    <qti-match-interaction response-identifier="M" class="qti-match-tabular" max-associations="2">
      <qti-simple-match-set><qti-simple-associable-choice identifier="S1" match-max="1">Source</qti-simple-associable-choice></qti-simple-match-set>
      <qti-simple-match-set>
        <qti-simple-associable-choice identifier="T1" match-max="1">One</qti-simple-associable-choice>
        <qti-simple-associable-choice identifier="T2" match-max="1">Two</qti-simple-associable-choice>
      </qti-simple-match-set>
    </qti-match-interaction>
    <qti-match-interaction response-identifier="K" max-associations="2">
      <qti-simple-match-set>
        <qti-simple-associable-choice identifier="S1" match-max="1">Source one</qti-simple-associable-choice>
        <qti-simple-associable-choice identifier="S2" match-max="1">Source two</qti-simple-associable-choice>
      </qti-simple-match-set>
      <qti-simple-match-set>
        <qti-simple-associable-choice identifier="T1" match-max="2">Target one</qti-simple-associable-choice>
        <qti-simple-associable-choice identifier="T2" match-max="2">Target two</qti-simple-associable-choice>
      </qti-simple-match-set>
    </qti-match-interaction>
    <qti-extended-text-interaction response-identifier="E"/>
  </qti-item-body>
</qti-assessment-item>`;

  /** Everything that can take focus: tab stops and programmatically focusable controls */
  const focusable = () => Array.from(container.querySelectorAll<HTMLElement>(
    'a[href], button, input, select, textarea, [tabindex], [contenteditable="true"]',
  )).filter((element) => {
    if ((element as HTMLButtonElement).disabled) return false;
    if (element.closest('[hidden]') || element.closest('[inert]')) return false;
    const tabindex = element.getAttribute('tabindex');
    if (tabindex === '-1' && !['A', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA'].includes(element.tagName)) return false;
    return true;
  });

  it('leaves nothing focusable in any interaction, and draws no read-only display or marks', () => {
    mounted = mountItem(container, ITEM, { interactionState: 'disabled' });
    expect(focusable().map((element) => element.outerHTML.slice(0, 120))).toEqual([]);
    expect(container.querySelector('.cutie-inline-value:not([hidden]), .cutie-answer-mark, .cutie-answer-combined')).toBeNull();
  });
});
