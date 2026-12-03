/* spell-checker: ignore hottext */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type MountedItem, mountItem } from './mountItem.js';

/**
 * The marks drawn once answers are shown, in a mounted item: how they sit
 * with the context labels the item gives its inline controls.
 */
describe('answer marks in a mounted item', () => {
  let container: HTMLElement;
  let mounted: MountedItem | null;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    mounted = null;
  });

  afterEach(() => {
    mounted?.unmount();
    container.remove();
  });

  const declaration = (identifier: string, value: string, correct: string) => `
    <qti-response-declaration identifier="${identifier}" cardinality="single" base-type="string">
      <qti-default-value><qti-value>${value}</qti-value></qti-default-value>
      <qti-correct-response><qti-value>${correct}</qti-value></qti-correct-response>
    </qti-response-declaration>`;

  /** An element's accessible name from its aria-labelledby, as a browser computes it */
  const nameOf = (element: Element): string =>
    (element.getAttribute('aria-labelledby') ?? '').split(/\s+/)
      .map((id) => (id === element.id && element instanceof HTMLInputElement ? element.value : container.querySelector(`[id="${id}"]`)?.textContent ?? ''))
      .join(' ');

  it('keeps one blank\'s mark out of its neighbor\'s name', () => {
    mounted = mountItem(container, `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="item" title="Item">
  ${declaration('R1', 'carbon', 'hydrogen')}
  ${declaration('R2', 'oxygen', 'oxygen')}
  <qti-item-body data-cutie-evaluation="incorrect">
    <p>Water has two atoms of <qti-text-entry-interaction response-identifier="R1"/> bonded to one atom of <qti-text-entry-interaction response-identifier="R2"/>.</p>
  </qti-item-body>
</qti-assessment-item>`);

    // Once final, each blank is its read-only value box, in one box with its mark
    const [first, second] = Array.from(container.querySelectorAll('.cutie-inline-value'));
    const marks = Array.from(container.querySelectorAll('.cutie-answer-mark'));
    expect(marks).toHaveLength(2);

    // Each blank keeps the sentence around it as its name, never a mark's words
    for (const box of [first!, second!]) {
      const name = nameOf(box);
      expect(name).not.toMatch(/Your answer|Correct answer/);
    }
    expect(nameOf(second!)).toContain('bonded to one atom of');
    // The comma read before a mark isn't part of a neighbor's name either
    expect(nameOf(second!)).not.toContain(',');

    // Each mark describes its own blank, and only that one
    expect(first!.getAttribute('aria-describedby')).toContain(marks[0]!.id);
    expect(first!.getAttribute('aria-describedby')).not.toContain(marks[1]!.id);
    expect(second!.getAttribute('aria-describedby')).toContain(marks[1]!.id);
  });

  /** A finished item with a constraint hint or required marker on every kind of interaction */
  const FINISHED_ITEM = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="item" title="Item">
  <qti-response-declaration identifier="C" cardinality="multiple" base-type="identifier">
    <qti-default-value><qti-value>A</qti-value></qti-default-value>
    <qti-correct-response><qti-value>B</qti-value></qti-correct-response>
  </qti-response-declaration>
  ${declaration('T', 'carbon', 'hydrogen')}
  <qti-response-declaration identifier="G" cardinality="multiple" base-type="directedPair">
    <qti-default-value><qti-value>W1 G1</qti-value></qti-default-value>
    <qti-correct-response><qti-value>W2 G1</qti-value></qti-correct-response>
  </qti-response-declaration>
  <qti-response-declaration identifier="H" cardinality="multiple" base-type="identifier">
    <qti-default-value><qti-value>H1</qti-value></qti-default-value>
    <qti-correct-response><qti-value>H2</qti-value></qti-correct-response>
  </qti-response-declaration>
  <qti-response-declaration identifier="D" cardinality="single" base-type="identifier">
    <qti-default-value><qti-value>LYON</qti-value></qti-default-value>
    <qti-correct-response><qti-value>PARIS</qti-value></qti-correct-response>
  </qti-response-declaration>
  <qti-response-declaration identifier="M" cardinality="multiple" base-type="directedPair">
    <qti-default-value><qti-value>S1 T1</qti-value></qti-default-value>
    <qti-correct-response><qti-value>S1 T2</qti-value></qti-correct-response>
  </qti-response-declaration>
  <qti-item-body data-cutie-evaluation="incorrect">
    <qti-choice-interaction response-identifier="C" max-choices="2" min-choices="1">
      <qti-simple-choice identifier="A">Alpha</qti-simple-choice>
      <qti-simple-choice identifier="B">Beta</qti-simple-choice>
    </qti-choice-interaction>
    <p>Water is <qti-text-entry-interaction response-identifier="T" pattern-mask=".+" data-patternmask-message="Response required"/>. France's capital is <qti-inline-choice-interaction response-identifier="D" required="true"><qti-inline-choice identifier="LYON">Lyon</qti-inline-choice><qti-inline-choice identifier="PARIS">Paris</qti-inline-choice></qti-inline-choice-interaction>.</p>
    <qti-gap-match-interaction response-identifier="G" min-associations="1">
      <qti-gap-text identifier="W1" match-max="1">one</qti-gap-text>
      <qti-gap-text identifier="W2" match-max="1">two</qti-gap-text>
      <p>Fill <qti-gap identifier="G1"/>.</p>
    </qti-gap-match-interaction>
    <qti-hottext-interaction response-identifier="H" max-choices="2" min-choices="1">
      <p><qti-hottext identifier="H1">first</qti-hottext> and <qti-hottext identifier="H2">second</qti-hottext>.</p>
    </qti-hottext-interaction>
    <qti-match-interaction response-identifier="M" class="qti-match-tabular" max-associations="1" min-associations="1">
      <qti-simple-match-set><qti-simple-associable-choice identifier="S1" match-max="1">Source</qti-simple-associable-choice></qti-simple-match-set>
      <qti-simple-match-set>
        <qti-simple-associable-choice identifier="T1" match-max="1">One</qti-simple-associable-choice>
        <qti-simple-associable-choice identifier="T2" match-max="1">Two</qti-simple-associable-choice>
      </qti-simple-match-set>
    </qti-match-interaction>
  </qti-item-body>
</qti-assessment-item>`;

  /** The text an element's aria-describedby points at, one entry per id */
  const descriptions = (element: Element): string[] =>
    (element.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean)
      .map((id) => container.querySelector(`[id="${id}"]`)?.textContent?.replace(/\u2060/g, '').trim() ?? `missing ${id}`);

  it('keeps constraint hints and required markers once finished, muted context ahead of the marks', () => {
    mounted = mountItem(container, FINISHED_ITEM, { interactionState: 'readonly' });

    // Every hint is shown, not in an error state
    const hints = Array.from(container.querySelectorAll<HTMLElement>('.cutie-constraint-text, .cutie-required-indicator'));
    expect(hints.length).toBeGreaterThanOrEqual(5);
    for (const hint of hints) {
      expect(hint.hidden).toBe(false);
      expect(hint.classList.contains('cutie-constraint-error')).toBe(false);
    }

    // Each group is still described by its hint
    for (const rid of ['C', 'G', 'H', 'M']) {
      const hint = container.querySelector(`[id="constraint-${rid}"]`)!;
      expect(container.querySelector(`[aria-describedby~="constraint-${rid}"]`)).not.toBeNull();
      expect(hint.textContent).not.toBe('');
    }

    // A control carrying both: the hint first, then the mark (a text entry,
    // once final, is a read-only value box in its place, as a drop-down)
    const input = container.querySelector<HTMLInputElement>('input.cutie-text-entry-interaction')!;
    const entry = container.querySelector<HTMLElement>(`[id="${input.getAttribute('data-cutie-value-box')}"]`)!;
    expect(input.hidden).toBe(true);
    expect(entry.hidden).toBe(false);
    expect(descriptions(entry)).toEqual(['Response required.', 'Correct answer: hydrogen.', 'Blank 1 of 2.']);
    expect(entry.getAttribute('role')).toBe('textbox');
    expect(entry.getAttribute('aria-readonly')).toBe('true');
    expect(nameOf(entry)).toContain('Water is');

    // Marks describe their own controls; a chosen control outside the key has none
    const choice = (value: string) => container.querySelector(`.cutie-choice-interaction input[value="${value}"]`)!;
    expect(descriptions(choice('B'))).toEqual(['Correct answer.']);
    expect(choice('A').hasAttribute('aria-describedby')).toBe(false);
    // A gap is described by what it holds, then its mark
    expect(descriptions(container.querySelector('.cutie-gap')!)).toEqual(['one.', 'Correct answer: two.']);
    expect(descriptions(container.querySelector('[data-hottext-identifier="H2"]')!)).toEqual(['Correct answer.']);
    expect(container.querySelector('[data-hottext-identifier="H1"]')!.hasAttribute('aria-describedby')).toBe(false);
    const cell = (value: string) => container.querySelector(`.cutie-match-table input[value="${value}"]`)!;
    expect(descriptions(cell('S1 T2'))).toEqual(['Correct answer.']);
    expect(cell('S1 T1').hasAttribute('aria-describedby')).toBe(false);

    // A drop-down shows a read-only value box in its place: named exactly like it, described by hint, mark, position
    const select = container.querySelector('select')!;
    const box = container.querySelector<HTMLElement>('.cutie-inline-choice-value')!;
    expect(select.hidden).toBe(true);
    expect(box.hidden).toBe(false);
    expect(descriptions(box)).toEqual(['Selection required.', 'Correct answer: Paris.', 'Blank 2 of 2.']);
    expect(box.getAttribute('aria-labelledby')).toBe(select.getAttribute('aria-labelledby'));
    expect(nameOf(box).replace(/\s+/g, ' ')).toBe('France\'s capital is blank .');
  });

  it('ends every description piece in a sentence', () => {
    mounted = mountItem(container, FINISHED_ITEM, { interactionState: 'readonly' });
    const pieces = Array.from(container.querySelectorAll('[aria-describedby]'))
      .flatMap((element) => descriptions(element));
    expect(pieces.length).toBeGreaterThan(8);
    expect(pieces.filter((piece) => !/[.!?]$/.test(piece))).toEqual([]);
  });

  it('changes no read-only or aria-disabled control\'s border on focus', () => {
    mounted = mountItem(container, FINISHED_ITEM, { interactionState: 'readonly' });
    const css = Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '')
      .join('\n')
      .replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = Array.from(css.matchAll(/([^{}]+)\{([^{}]*)\}/g), ([, selector, body]) => ({ selector: selector!.trim(), body: body! }));
    // Rules that change a border on focus (a reset to none changes nothing)
    const focusBorder = rules.filter(({ selector, body }) =>
      /:focus/.test(selector) && /(^|[;\s])border(-color|-width)?\s*:(?!\s*none)/.test(body));
    expect(focusBorder.length).toBeGreaterThan(0);
    /** A selector list's selectors, split at top-level commas only */
    const selectors = (list: string) => {
      const parts: string[] = [];
      let depth = 0;
      let current = '';
      for (const char of list) {
        if (char === '(') depth++;
        if (char === ')') depth--;
        if (char === ',' && depth === 0) { parts.push(current.trim()); current = ''; } else current += char;
      }
      return [...parts, current.trim()];
    };
    // Each is scoped to controls that can still change: never a read-only or disabled one
    const unscoped = focusBorder
      .flatMap(({ selector }) => selectors(selector))
      .filter((part) => /:focus/.test(part) && !/:not\((:read-only|:disabled|\[aria-disabled="true"\])\)|--readonly|--disabled|:not\(\.cutie-[a-z-]+--disabled\)/.test(part));
    expect(unscoped).toEqual([]);
  });

  it('draws no evaluation state with an outline, so the focus ring is never overridden', () => {
    mounted = mountItem(container, FINISHED_ITEM, { interactionState: 'readonly' });
    const css = Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '')
      .join('\n')
      .replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = Array.from(css.matchAll(/([^{}]+)\{([^{}]*)\}/g), ([, selector, body]) => ({ selector: selector!.trim(), body: body! }));
    const stateRules = rules.filter(({ selector }) =>
      /data-cutie-answer|cutie-answer-|answers-shown|--evaluated|--readonly/.test(selector) && !/:focus/.test(selector));
    expect(stateRules.length).toBeGreaterThan(10);
    // (A reset to none draws nothing: the value in a combined box gives its ring to the box)
    const withOutline = stateRules.filter(({ body }) => /(^|[;\s])outline(-[a-z]+)?\s*:(?!\s*none)/.test(body)).map(({ selector }) => selector);
    expect(withOutline).toEqual([]);
  });

  it('keeps the selection as it looked while answering: no fill and nothing darker once final', () => {
    mounted = mountItem(container, FINISHED_ITEM, { interactionState: 'readonly' });
    const css = Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '')
      .join('\n')
      .replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = Array.from(css.matchAll(/([^{}]+)\{([^{}]*)\}/g), ([, selector, body]) => ({ selector: selector!.trim(), body: body! }));
    const stateRules = rules.filter(({ selector }) =>
      /data-cutie-answer|cutie-answer-|answers-shown|--evaluated|--readonly|--chosen|:read-only/.test(selector)
      // (not the pending-submission rules, which exclude the final state)
      && !/:not\([^)]*(--readonly|:read-only)\)/.test(selector));
    expect(stateRules.length).toBeGreaterThan(10);
    // The only fill a final state sets on the learner's things is the plain
    // background; the light grey is for the key's read-only chips alone
    const isKeyChip = (selector: string) => /cutie-answer-keyed|cutie-answer-value|cutie-correct-answer\b/.test(selector);
    const fills = stateRules.flatMap(({ selector, body }) =>
      Array.from(body.matchAll(/background(?:-color)?\s*:\s*([^;]+)/g), ([, value]) => ({ selector, value: value!.trim() })))
      .filter(({ selector, value }) => !['var(--cutie-bg)', 'transparent', 'none'].includes(value)
        && !(isKeyChip(selector) && value === 'var(--cutie-bg-alt)'));
    expect(fills).toEqual([]);
    // A key chip's edge is a thin solid line in the border color, never a
    // control's primary, and it has no fill: the same in every mode, nothing
    // for forced colors alone. Inline it is 1px; standing for a match slot it
    // takes the slot's 2px.
    const chipBorders = rules.filter(({ selector, body }) => isKeyChip(selector)
      && /(^|[;\s])border(-width|-color|-style)?\s*:/.test(body)
      && !/border:\s*(0|1px solid var\(--cutie-border\))\s*(;|$)/.test(body.trim())
      && !(selector.startsWith('.cutie-match-slots ') && /border-width:\s*2px\s*;/.test(body)
        && !/border(-style|-color)?\s*:/.test(body.replace(/border-(width|radius)\s*:[^;]*;/g, ''))))
      .map(({ selector }) => selector);
    expect(chipBorders).toEqual([]);
    expect(css).not.toMatch(/forced-colors[^{]*\{[^}]*cutie-answer-keyed/);
    // No derived tint, and no line drawn in the text color
    expect(css).not.toMatch(/--cutie-chosen-tint/);
    const textLines = stateRules.filter(({ body }) => /(border|text-decoration)[a-z-]*\s*:[^;]*var\(--cutie-text\)/.test(body))
      .map(({ selector }) => selector);
    expect(textLines).toEqual([]);
    // A chosen option box keeps its primary border, the same rule in every state
    const chosen = rules.filter(({ selector }) => selector.includes('.cutie-simple-choice:has(> input:checked)'));
    expect(chosen.some(({ body }) => /border-color:\s*var\(--cutie-primary\)/.test(body) && /border-width:\s*4px/.test(body))).toBe(true);
    // A placed source has the same selected border, in every state
    const filled = rules.filter(({ selector }) => /\.cutie-match-slot--filled$/.test(selector));
    expect(filled.some(({ body }) => /border-color:\s*var\(--cutie-primary\)/.test(body) && /border-width:\s*4px/.test(body))).toBe(true);
    // Nothing is dashed once answers are shown (a drop target, while
    // answering, is the only dashed edge)
    expect(stateRules.filter(({ body }) => /dashed/.test(body)).map(({ selector }) => selector)).toEqual([]);
    // Nothing chosen loses its selected weight, right or wrong: no rule for a
    // chosen thing sets another border width or style, or a transparent edge
    const lighterChosen = rules.filter(({ selector, body }) =>
      /\[data-cutie-answer="yours[^"]*"\]|--chosen|input:checked|--filled/.test(selector)
      && (/dashed|transparent/.test(body)
        || Array.from(body.matchAll(/border(?:-[a-z]+)?-(width|style)\s*:\s*([^;]+)/g))
          .some(([, prop, value]) => value!.trim() !== (prop === 'width' ? '4px' : 'solid'))))
      .map(({ selector }) => selector);
    expect(lighterChosen).toEqual([]);
    // A drop target (while answering, filled or not) is 2px dashed, never a 4px dashed edge
    const dropTargets = rules.filter(({ selector }) => /--drop-target\b|--drag-over\b/.test(selector) && /cutie-(gap|match-slot)--/.test(selector));
    expect(dropTargets.length).toBeGreaterThan(0);
    expect(dropTargets.filter(({ body }) => /dashed/.test(body) && !/(border:\s*2px dashed|border-width:\s*2px)/.test(body))
      .map(({ selector }) => selector)).toEqual([]);
    // Only an option with neither signal steps back: a lighter grey edge,
    // derived from the theme's border and background, at its width
    const lighter = rules.filter(({ body }) => /color-mix\(in srgb, var\(--cutie-border\)/.test(body));
    expect(lighter.map(({ selector }) => selector))
      .toEqual(['.cutie-choice-interaction--answers-shown .cutie-simple-choice:not([data-cutie-answer])']);
    expect(lighter[0]!.body).not.toMatch(/border-(width|style)/);
    expect(css).not.toMatch(/border-color:\s*transparent/);
  });
});
