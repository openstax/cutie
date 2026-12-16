import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { MappingMetadata } from '../../utils/mappingDeclaration.js';
import { MappingMetadataFields } from './MappingMetadataFields.js';

// Tell React this environment supports act()
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('MappingMetadataFields', () => {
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

  const render = (metadata: MappingMetadata) => {
    const onChange = vi.fn<(metadata: MappingMetadata) => void>();
    act(() => root.render(<MappingMetadataFields metadata={metadata} onChange={onChange} />));
    return onChange;
  };

  /** The input a label names */
  const field = (label: string) =>
    Array.from(container.querySelectorAll('label')).find((l) => l.textContent === label)!.control as HTMLInputElement;
  /** The text of everything an input is described by */
  const description = (input: HTMLInputElement) =>
    (input.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean)
      .map((id) => document.getElementById(id)!.textContent);
  const setValue = (element: HTMLInputElement, text: string) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    act(() => {
      setter.call(element, text);
      element.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };

  it('labels each input, and says an empty default is 0', () => {
    render({});
    for (const label of ['Default Value', 'Lower Bound', 'Upper Bound']) {
      expect(field(label).type).toBe('number');
      expect(field(label).value).toBe('');
      expect(field(label).getAttribute('aria-invalid')).toBeNull();
    }
    expect(description(field('Default Value'))).toEqual(['Leave empty for 0']);
  });

  it('keeps the other fields\' text when one is edited', () => {
    const onChange = render({ defaultValue: 'INF', lowerBound: '1.5abc', upperBound: '2' });
    setValue(field('Upper Bound'), '3');
    expect(onChange.mock.calls).toEqual([[{ defaultValue: 'INF', lowerBound: '1.5abc', upperBound: '3' }]]);
  });

  it.each([
    ['Default Value', 'defaultValue'],
    ['Lower Bound', 'lowerBound'],
    ['Upper Bound', 'upperBound'],
  ] as const)('gives undefined when %s is cleared', (label, key) => {
    const metadata = { defaultValue: '1', lowerBound: '0', upperBound: '2' };
    const onChange = render(metadata);
    setValue(field(label), '');
    expect(onChange.mock.calls).toEqual([[{ ...metadata, [key]: undefined }]]);
  });

  it('says when a saved bound limits nothing', () => {
    render({ lowerBound: '-INF', upperBound: 'INF' });
    expect(description(field('Lower Bound'))).toEqual(['Saved value: -INF, same as leaving this empty']);
    expect(description(field('Upper Bound'))).toEqual(['Saved value: INF, same as leaving this empty']);
  });

  it('flags a default written as "", which is not the same as an absent one', () => {
    render({ defaultValue: '' });
    expect(field('Default Value').getAttribute('aria-invalid')).toBe('true');
    expect(description(field('Default Value'))).toContain(
      'Default Value must be a number, such as 2 or -0.5. Scoring can\'t use the saved value "".',
    );
  });
});
