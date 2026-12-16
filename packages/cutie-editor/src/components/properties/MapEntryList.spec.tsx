import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { MapEntry } from '../../utils/mappingDeclaration.js';
import { MapEntryList } from './MapEntryList.js';

// Tell React this environment supports act()
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('MapEntryList', () => {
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

  const render = (entries: MapEntry[], keyName?: string) => {
    const onEntriesChange = vi.fn<(entries: MapEntry[]) => void>();
    act(() => root.render(
      <MapEntryList
        entries={entries}
        onEntriesChange={onEntriesChange}
        onAddEntry={() => undefined}
        keyName={keyName}
        responseDisplay={(response, onChange, row) => (
          <input
            value={response}
            onChange={(e) => onChange(e.target.value)}
            aria-label={`${row.labelBase} response`}
            aria-describedby={row.describedBy}
            aria-invalid={row.invalid || undefined}
          />
        )}
      />
    ));
    return onEntriesChange;
  };

  const labelled = (label: string) => container.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!;
  const row = (number: number) => container.querySelectorAll('.map-entry-row')[number - 1];
  const error = (number: number) => row(number).querySelector('.property-error')!;
  const setValue = (element: HTMLInputElement, text: string) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    act(() => {
      setter.call(element, text);
      element.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };

  it('names each row\'s controls, and flags nothing in valid entries', () => {
    render([{ mapKey: 'a', mappedValue: '1.50' }, { mapKey: '', mappedValue: '1e2' }]);
    expect(labelled('Mapping 1 points').value).toBe('1.50');
    expect(labelled('Mapping 2 points').value).toBe('1e2');
    expect(labelled('Mapping 1 response').value).toBe('a');
    expect(row(1).querySelector('button')!.getAttribute('aria-label')).toBe('Remove Mapping 1');
    expect(container.querySelector('[aria-invalid]')).toBeNull();
    expect(error(1).textContent).toBe('');
    expect(error(2).textContent).toBe('');
  });

  it.each(['1.5abc', ''])('flags saved points of "%s", quoting them', (mappedValue) => {
    render([{ mapKey: 'a', mappedValue }]);
    const points = labelled('Mapping 1 points');
    expect(points.value).toBe('');
    expect(points.getAttribute('aria-invalid')).toBe('true');
    expect(points.getAttribute('aria-describedby')).toBe(error(1).id);
    expect(error(1).textContent).toBe(
      `Mapping 1 points must be a number, such as 2 or -0.5. Scoring can't use the saved value "${mappedValue}".`,
    );
    expect(labelled('Mapping 1 response').getAttribute('aria-invalid')).toBeNull();
  });

  it('notes valid points the input can\'t show, without a warning', () => {
    render([{ mapKey: 'a', mappedValue: 'INF' }]);
    const points = labelled('Mapping 1 points');
    const note = row(1).querySelector('.property-hint')!;
    expect(note.textContent).toBe('Saved value: INF');
    expect(points.getAttribute('aria-describedby')).toBe(note.id);
    expect(points.getAttribute('aria-invalid')).toBeNull();
    expect(error(1).textContent).toBe('');
  });

  it('flags absent points as missing', () => {
    render([{ mapKey: 'a' }]);
    expect(error(1).textContent).toBe('Mapping 1 points is missing. Enter a number.');
    expect(labelled('Mapping 1 points').getAttribute('aria-describedby')).toBe(error(1).id);
  });

  it('flags an absent response on its control', () => {
    render([{ mappedValue: '1' }]);
    expect(error(1).textContent).toBe('Mapping 1 response is missing.');
    expect(labelled('Mapping 1 response').getAttribute('aria-invalid')).toBe('true');
    expect(labelled('Mapping 1 response').getAttribute('aria-describedby')).toBe(error(1).id);
    expect(labelled('Mapping 1 points').getAttribute('aria-invalid')).toBeNull();
  });

  it('calls the key by its keyName, and shows a row\'s warnings together', () => {
    render([{}], 'pair');
    expect(error(1).textContent).toBe('Mapping 1 pair is missing. Mapping 1 points is missing. Enter a number.');
  });

  it('passes other rows through unchanged', () => {
    const others: MapEntry[] = [{ mappedValue: '1.5abc', caseSensitive: '1' }, { mapKey: 'b' }];
    const onEntriesChange = render([...others, { mapKey: 'c', mappedValue: '1' }]);
    setValue(labelled('Mapping 3 points'), '3');
    setValue(labelled('Mapping 3 response'), 'd');
    expect(onEntriesChange.mock.calls).toEqual([
      [[...others, { mapKey: 'c', mappedValue: '3' }]],
      [[...others, { mapKey: 'd', mappedValue: '1' }]],
    ]);
  });

  it('gives undefined for cleared points', () => {
    const onEntriesChange = render([{ mapKey: 'a', mappedValue: '1' }]);
    setValue(labelled('Mapping 1 points'), '');
    expect(onEntriesChange.mock.calls).toEqual([[[{ mapKey: 'a', mappedValue: undefined }]]]);
  });
});
