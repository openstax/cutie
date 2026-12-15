import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { Path } from 'slate';
import { ChoicePropertiesPanel } from './PropertiesPanel.js';
import type { ElementAttributes, QtiChoiceInteraction, XmlNode } from '../../types.js';

// Tell React this environment supports act()
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const choiceInteraction = (attributes: QtiChoiceInteraction['attributes']): QtiChoiceInteraction => ({
  type: 'qti-choice-interaction',
  attributes,
  children: [],
  responseDeclaration: {
    tagName: 'qti-response-declaration',
    attributes: {
      identifier: attributes['response-identifier'],
      cardinality: attributes['max-choices'] === '1' ? 'single' : 'multiple',
      'base-type': 'identifier',
    },
    children: [],
  },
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
  const render = (attributes: { 'max-choices': string; 'min-choices'?: string }) => {
    const onUpdate = vi.fn<(path: Path, attributes: ElementAttributes, responseDeclaration?: XmlNode) => void>();
    function Host() {
      const [element, setElement] = useState(
        choiceInteraction({ 'response-identifier': 'RESPONSE', ...attributes }),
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
});
