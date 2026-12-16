import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { Path } from 'slate';
import { ExtendedTextPropertiesPanel } from '../extendedText/PropertiesPanel.js';
import { TextEntryPropertiesPanel } from './PropertiesPanel.js';
import type { ElementAttributes, QtiTextEntryInteraction, XmlNode } from '../../types.js';

// Tell React this environment supports act()
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('TextEntryPropertiesPanel', () => {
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

  const entry = (key: string, value: string): XmlNode =>
    ({ tagName: 'qti-map-entry', attributes: { 'map-key': key, 'mapped-value': value }, children: [] });
  const mapping = (...children: XmlNode[]): XmlNode =>
    ({ tagName: 'qti-mapping', attributes: { 'default-value': 'INF', 'lower-bound': 'INF' }, children });

  const render = (mappingNode: XmlNode) => {
    const element: QtiTextEntryInteraction = {
      type: 'qti-text-entry-interaction',
      attributes: { 'response-identifier': 'RESPONSE' },
      children: [{ text: '' }],
      responseDeclaration: {
        tagName: 'qti-response-declaration',
        attributes: { identifier: 'RESPONSE', cardinality: 'single', 'base-type': 'string' },
        children: [mappingNode],
      },
    };
    const onUpdate = vi.fn<(path: Path, attributes: ElementAttributes, responseDeclaration?: XmlNode) => void>();
    act(() => root.render(<TextEntryPropertiesPanel element={element} path={[0]} onUpdate={onUpdate} />));
    return onUpdate;
  };

  const points = (row: number) => container.querySelectorAll<HTMLInputElement>('.map-entry-points-input')[row - 1];
  const setValue = (element: HTMLInputElement, text: string) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    act(() => {
      setter.call(element, text);
      element.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };

  it('keeps mapping values it can\'t show when another is edited', () => {
    const onUpdate = render(mapping(entry('a', '1.5abc'), entry('b', '2')));
    setValue(points(2), '3');
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onUpdate.mock.calls[0][2]!.children).toEqual([mapping(entry('a', '1.5abc'), entry('b', '3'))]);
  });

  it('flags the invalid value, and notes the valid ones', () => {
    render(mapping(entry('a', '1.5abc'), entry('b', '2')));
    expect(points(1).getAttribute('aria-invalid')).toBe('true');
    expect(points(2).getAttribute('aria-invalid')).toBeNull();

    const defaultValue = Array.from(container.querySelectorAll('label'))
      .find((label) => label.textContent === 'Default Value')!.control!;
    const description = defaultValue.getAttribute('aria-describedby')!.split(' ')
      .map((id) => document.getElementById(id)!.textContent);
    expect(description).toContain('Saved value: INF');
    expect(defaultValue.getAttribute('aria-invalid')).toBeNull();
  });
});

describe.each([
  ['text entry', 'qti-text-entry-interaction', TextEntryPropertiesPanel],
  ['extended text', 'qti-extended-text-interaction', ExtendedTextPropertiesPanel],
] as const)('numeric warnings in the %s panel', (_name, type, Panel) => {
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

  const render = (baseType: string, correct: string, key: string) => {
    const element = {
      type,
      attributes: { 'response-identifier': 'RESPONSE' },
      children: [{ text: '' }],
      responseDeclaration: {
        tagName: 'qti-response-declaration',
        attributes: { identifier: 'RESPONSE', cardinality: 'single', 'base-type': baseType },
        children: [
          { tagName: 'qti-correct-response', attributes: {}, children: [{ tagName: 'qti-value', attributes: {}, children: [correct] }] },
          { tagName: 'qti-mapping', attributes: {}, children: [{ tagName: 'qti-map-entry', attributes: { 'map-key': key, 'mapped-value': '1' }, children: [] }] },
        ],
      },
    };
    const onUpdate = vi.fn();
    act(() => root.render(<Panel element={element as never} path={[0]} onUpdate={onUpdate} />));
    expect(onUpdate).not.toHaveBeenCalled();
    const correctValue = Array.from(container.querySelectorAll('label')).find((label) => label.textContent === 'Correct value')!.control!;
    return [correctValue, container.querySelector('[aria-label="Mapping 1 response"]')!].map((control) => {
      const described = control.getAttribute('aria-describedby');
      return control.getAttribute('aria-invalid') === 'true' ? document.getElementById(described!)!.textContent : described;
    });
  };

  it('flags a value and a key that aren\'t whole numbers, and clears once they are', () => {
    const [value, key] = render('integer', '2.5', '1e3');
    expect(value).toMatch(/^Correct value must be a whole number/);
    expect(key).toMatch(/^Mapping 1 response must be a whole number/);
    expect(render('integer', '2', '1000')).toEqual([null, null]);
  });

  it('doesn\'t flag blank or decimal text', () => {
    expect(render('integer', '', '')).toEqual([null, null]);
    expect(render('float', '2.5', '1e3')).toEqual([null, null]);
  });

  it('flags a float that isn\'t one', () => {
    const [value, key] = render('float', '9.8 m/s', '1.5abc');
    expect(value).toMatch(/^Correct value must be a number/);
    expect(key).toMatch(/^Mapping 1 response must be a number/);
  });
});
