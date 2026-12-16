import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { Path } from 'slate';
import { ChoicePropertiesPanel } from './PropertiesPanel.js';
import type { ElementAttributes, QtiChoiceInteraction, QtiSimpleChoice, XmlNode } from '../../types.js';
import { getCorrectValues } from '../../utils/responseDeclaration.js';
import { getMapping } from '../../utils/mappingDeclaration.js';

// Tell React this environment supports act()
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface ResponseOptions {
  /** Identifiers of the interaction's simple choices */
  choices?: string[];
  /** Correct values; omitted means no correct response */
  correct?: string[];
  /** Saved cardinality; defaults to the one max-choices alone implies */
  cardinality?: 'single' | 'multiple';
  /** Map entries, as map-key to mapped-value */
  mapping?: Record<string, number>;
}

const simpleChoice = (identifier: string): QtiSimpleChoice => ({
  type: 'qti-simple-choice',
  attributes: { identifier },
  children: [{ type: 'choice-id-label', attributes: { identifier }, children: [{ text: '' }] }],
});

const xml = (tagName: string, attributes: Record<string, string>, children: XmlNode['children'] = []): XmlNode =>
  ({ tagName, attributes, children });

const choiceInteraction = (
  attributes: QtiChoiceInteraction['attributes'],
  { choices = [], correct, cardinality, mapping }: ResponseOptions = {},
): QtiChoiceInteraction => ({
  type: 'qti-choice-interaction',
  attributes,
  children: choices.map(simpleChoice),
  responseDeclaration: xml(
    'qti-response-declaration',
    {
      identifier: attributes['response-identifier'],
      cardinality: cardinality ?? (attributes['max-choices'] === '1' ? 'single' : 'multiple'),
      'base-type': 'identifier',
    },
    [
      ...(correct ? [xml('qti-correct-response', {}, correct.map(v => xml('qti-value', {}, [v])))] : []),
      ...(mapping
        ? [xml('qti-mapping', { 'default-value': '0' }, Object.entries(mapping).map(([key, value]) =>
          xml('qti-map-entry', { 'map-key': key, 'mapped-value': String(value) })))]
        : []),
    ],
  ),
});

describe('ChoicePropertiesPanel', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  /**
   * Render the panel with its saved attributes and response declaration in
   * state, as in SlateEditor, so saves reach the panel. `max-choices` always
   * has a value, as the parser and insertion default it to '1'.
   */
  const render = (
    attributes: { 'max-choices': string; 'min-choices'?: string },
    response?: ResponseOptions,
  ) => {
    const onUpdate = vi.fn<(path: Path, attributes: ElementAttributes, responseDeclaration?: XmlNode) => void>();
    function Host() {
      const [element, setElement] = useState(
        choiceInteraction({ 'response-identifier': 'RESPONSE', ...attributes }, response),
      );
      const update = (path: Path, attrs: ElementAttributes, responseDeclaration?: XmlNode) => {
        onUpdate(path, attrs, responseDeclaration);
        setElement(current => ({
          ...current,
          attributes: attrs as QtiChoiceInteraction['attributes'],
          responseDeclaration: responseDeclaration ?? current.responseDeclaration,
        }));
      };
      return <ChoicePropertiesPanel element={element} path={[0]} onUpdate={update} />;
    }
    act(() => root.render(<Host />));
    return onUpdate;
  };

  const field = (label: string) => {
    const labelElement = Array.from(container.querySelectorAll('label'))
      .find(l => l.firstChild?.textContent === label)!;
    return document.getElementById(labelElement.htmlFor) as HTMLInputElement;
  };
  const maxChoices = () => field('Max Choices');
  const minChoices = () => field('Min Choices');
  /** The error a field describes itself with, read through that field only */
  const fieldError = (input: HTMLInputElement) =>
    (input.getAttribute('aria-describedby') ?? '')
      .split(' ')
      .map(id => document.getElementById(id))
      .find(el => el?.classList.contains('property-error'))
      ?.textContent ?? '';

  const setValue = (element: HTMLInputElement, text: string) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    act(() => {
      setter.call(element, text);
      element.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  const savedAttributes = (onUpdate: ReturnType<typeof render>) => onUpdate.mock.lastCall![1];
  const savedDecl = (onUpdate: ReturnType<typeof render>, call = onUpdate.mock.calls.length - 1) =>
    onUpdate.mock.calls[call][2]!;
  const savedCardinality = (onUpdate: ReturnType<typeof render>, call?: number) =>
    savedDecl(onUpdate, call).attributes.cardinality;
  const savedCorrect = (onUpdate: ReturnType<typeof render>, call?: number) =>
    getCorrectValues(savedDecl(onUpdate, call));

  /** The correct-answers fieldset; leaves out the shuffle radios and the section toggle */
  const answers = () => container.querySelector('.toggleable-content fieldset')!;
  const answerRadios = () => Array.from(answers().querySelectorAll<HTMLInputElement>('input[type="radio"]'));
  const answerCheckboxes = () =>
    Array.from(answers().querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
  /** The answer control whose label reads `label` */
  const answer = (label: string) =>
    Array.from(answers().querySelectorAll('label'))
      .find(l => l.textContent === label)!
      .querySelector('input')!;
  const answerWarning = () => answers().querySelector('.property-error')!;
  const click = (input: HTMLInputElement) => {
    act(() => {
      input.focus();
      input.click();
    });
  };
  const TOO_MANY_CORRECT = 'Max Choices is 1, so learners can pick only one answer. Uncheck all but one correct answer.';

  it('flags Min Choices above Max Choices, and clears it when Max is raised', () => {
    render({ 'max-choices': '2', 'min-choices': '3' });
    expect(fieldError(minChoices())).toBe('Min Choices must be no more than Max Choices (2).');
    expect(minChoices().getAttribute('aria-invalid')).toBe('true');

    setValue(maxChoices(), '3');
    expect(fieldError(minChoices())).toBe('');
    expect(minChoices().getAttribute('aria-invalid')).toBeNull();
  });

  it('flags Min Choices, not Max Choices, when Max is lowered below the saved Min', () => {
    const onUpdate = render({ 'max-choices': '3', 'min-choices': '2' });
    expect(fieldError(minChoices())).toBe('');

    setValue(maxChoices(), '1');
    expect(minChoices().getAttribute('aria-invalid')).toBe('true');
    expect(fieldError(minChoices())).toBe('Min Choices must be no more than Max Choices (1).');
    expect(maxChoices().getAttribute('aria-invalid')).toBeNull();
    expect(fieldError(maxChoices())).toBe('');
    expect(savedAttributes(onUpdate)).toMatchObject({ 'max-choices': '1', 'min-choices': '2' });
  });

  it('saves a Min Choices typed above Max Choices, and flags it', () => {
    const onUpdate = render({ 'max-choices': '1' });
    setValue(minChoices(), '3');
    expect(fieldError(minChoices())).toBe('Min Choices must be no more than Max Choices (1).');
    expect(savedAttributes(onUpdate)).toMatchObject({ 'min-choices': '3' });
  });

  it('does not flag Min Choices when Max Choices is 0 (no limit)', () => {
    render({ 'max-choices': '0', 'min-choices': '5' });
    expect(fieldError(minChoices())).toBe('');
    expect(minChoices().getAttribute('aria-invalid')).toBeNull();
  });

  it('flags Min Choices against the default for a loaded empty Max Choices', () => {
    render({ 'max-choices': '', 'min-choices': '2' });
    expect(fieldError(minChoices())).toBe('Min Choices must be no more than Max Choices (1, the default).');
    expect(fieldError(maxChoices())).toBe('Required. Enter a whole number, 0 or more.');
  });

  describe('Max Choices and correct answers', () => {
    const choices = ['A', 'B', 'C'];

    it('keeps every correct answer while 12 is typed through 1', () => {
      const onUpdate = render({ 'max-choices': '3' }, { choices, correct: ['A', 'B'] });
      setValue(maxChoices(), '1');
      setValue(maxChoices(), '12');

      expect(onUpdate.mock.calls[0][1]).toMatchObject({ 'max-choices': '1' });
      expect(savedCardinality(onUpdate, 0)).toBe('multiple');
      expect(savedCorrect(onUpdate, 0)).toEqual(['A', 'B']);

      expect(savedAttributes(onUpdate)).toMatchObject({ 'max-choices': '12' });
      expect(savedCardinality(onUpdate)).toBe('multiple');
      expect(savedCorrect(onUpdate)).toEqual(['A', 'B']);
    });

    it('keeps every correct answer when stepped 2 to 1 to 2', () => {
      const onUpdate = render({ 'max-choices': '2' }, { choices, correct: ['A', 'B'] });
      setValue(maxChoices(), '1');
      setValue(maxChoices(), '2');

      expect(savedCorrect(onUpdate)).toEqual(['A', 'B']);
      expect(answer('A').checked).toBe(true);
      expect(answer('B').checked).toBe(true);
      expect(answer('A').type).toBe('checkbox');
    });

    it('warns at Max Choices 1 with two correct answers, and moves focus to the radio once one is left', () => {
      const onUpdate = render({ 'max-choices': '2' }, { choices, correct: ['A', 'B'] });
      expect(answerWarning()).not.toBeNull();
      expect(answerWarning().textContent).toBe('');
      expect(answers().getAttribute('aria-describedby')).toBeNull();

      setValue(maxChoices(), '1');
      expect(answerWarning().textContent).toBe(TOO_MANY_CORRECT);
      expect(answers().getAttribute('aria-describedby')).toBe(answerWarning().id);
      expect(answerRadios()).toHaveLength(0);
      expect(answerCheckboxes()).toHaveLength(3);

      click(answer('B'));
      expect(savedCardinality(onUpdate)).toBe('single');
      expect(savedCorrect(onUpdate)).toEqual(['A']);
      expect(answerRadios()).toHaveLength(3);
      expect(answerWarning().textContent).toBe('');
      expect(answers().getAttribute('aria-describedby')).toBeNull();
      expect(document.activeElement).toBe(answer('A'));
      expect(answer('A').checked).toBe(true);
    });

    it('replaces the correct answer when another radio is picked at Max Choices 1', () => {
      const onUpdate = render({ 'max-choices': '1' }, { choices, correct: ['A'] });
      expect(answerRadios()).toHaveLength(3);

      click(answer('B'));
      expect(savedCardinality(onUpdate)).toBe('single');
      expect(savedCorrect(onUpdate)).toEqual(['B']);
    });

    it('switches to multiple and keeps the answer when Max Choices goes from 1 to 3', () => {
      const onUpdate = render({ 'max-choices': '1' }, { choices, correct: ['A'] });
      setValue(maxChoices(), '3');
      expect(savedCardinality(onUpdate)).toBe('multiple');
      expect(savedCorrect(onUpdate)).toEqual(['A']);
    });

    it('saves single cardinality when the correct answer is turned off at Max Choices 1', () => {
      const onUpdate = render(
        { 'max-choices': '1' },
        { choices, correct: ['A', 'B'], cardinality: 'multiple' },
      );
      expect(answerWarning().textContent).toBe(TOO_MANY_CORRECT);

      const toggle = Array.from(container.querySelectorAll('label'))
        .find(l => l.textContent === 'Set correct answer')!
        .querySelector('input')!;
      click(toggle);
      expect(savedCardinality(onUpdate)).toBe('single');
      expect(savedDecl(onUpdate).children.some(c => typeof c !== 'string' && c.tagName === 'qti-correct-response'))
        .toBe(false);
      expect(container.textContent).not.toContain(TOO_MANY_CORRECT);
    });

    it('leaves mapping entries alone when Max Choices changes', () => {
      const onUpdate = render(
        { 'max-choices': '3' },
        { choices, correct: ['A', 'B'], mapping: { A: 1, B: 2 } },
      );
      setValue(maxChoices(), '1');
      setValue(maxChoices(), '12');
      for (const call of onUpdate.mock.calls.keys()) {
        expect(getMapping(savedDecl(onUpdate, call))?.entries).toEqual([
          { mapKey: 'A', mappedValue: '1' },
          { mapKey: 'B', mappedValue: '2' },
        ]);
      }
    });

    describe('a correct value with no matching choice', () => {
      const orphaned = () => render(
        { 'max-choices': '1' },
        { choices: ['A', 'B'], correct: ['A', 'X'], cardinality: 'multiple' },
      );

      it('lists it as a checkbox, and unchecking it leaves the other as the radio answer', () => {
        const onUpdate = orphaned();
        expect(answerWarning().textContent).toBe(TOO_MANY_CORRECT);
        expect(answer('X (no matching choice)').type).toBe('checkbox');

        click(answer('X (no matching choice)'));
        expect(savedCardinality(onUpdate)).toBe('single');
        expect(savedCorrect(onUpdate)).toEqual(['A']);
        expect(answerRadios()).toHaveLength(2);
        expect(document.activeElement).toBe(answer('A'));
      });

      it('keeps it as the checked, focused radio when the other answer is unchecked', () => {
        const onUpdate = orphaned();
        click(answer('A'));
        expect(savedCardinality(onUpdate)).toBe('single');
        expect(savedCorrect(onUpdate)).toEqual(['X']);
        expect(answer('X (no matching choice)').type).toBe('radio');
        expect(answer('X (no matching choice)').checked).toBe(true);
        expect(document.activeElement).toBe(answer('X (no matching choice)'));
      });
    });
  });
});
