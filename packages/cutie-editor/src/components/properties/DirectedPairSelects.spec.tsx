import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { DirectedPairSelects } from './DirectedPairSelects.js';

// Tell React this environment supports act()
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('DirectedPairSelects', () => {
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

  const render = (value: string) => {
    const onChange = vi.fn<(value: string) => void>();
    act(() => root.render(
      <DirectedPairSelects
        value={value}
        onChange={onChange}
        sourceIds={['S1', 'S2']}
        targetIds={['T1', 'T2']}
        sourcePlaceholder="Source..."
        targetPlaceholder="Target..."
        sourceLabel="Row source"
        targetLabel="Row target"
      />
    ));
    return onChange;
  };

  const source = () => container.querySelector<HTMLSelectElement>('select[aria-label="Row source"]')!;
  const target = () => container.querySelector<HTMLSelectElement>('select[aria-label="Row target"]')!;
  const hasPlaceholder = (select: HTMLSelectElement) =>
    Array.from(select.options).some((option) => option.value === '');
  const pick = (select: HTMLSelectElement, value: string) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!;
    act(() => {
      setter.call(select, value);
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
  };

  it('labels each select', () => {
    render('S1 T1');
    expect(source()).not.toBeNull();
    expect(target()).not.toBeNull();
  });

  it('shows both placeholders for a value that is not a directedPair, and completes the pair on a pick', () => {
    const onChange = render('A G1 junk');
    expect(source().value).toBe('');
    expect(target().value).toBe('');

    pick(source(), 'S2');
    expect(onChange).toHaveBeenCalledWith('S2 T1');
  });

  it('shows no placeholders for a pair of current identifiers, and keeps the other side on a pick', () => {
    const onChange = render('S1 T1');
    expect(source().value).toBe('S1');
    expect(target().value).toBe('T1');
    expect(hasPlaceholder(source())).toBe(false);
    expect(hasPlaceholder(target())).toBe(false);

    pick(target(), 'T2');
    expect(onChange).toHaveBeenCalledWith('S1 T2');
  });

  it('shows the placeholder for a stale identifier, not the first option', () => {
    const onChange = render('S9 T1');
    expect(source().value).toBe('');
    expect(target().value).toBe('T1');

    pick(source(), 'S1');
    expect(onChange).toHaveBeenCalledWith('S1 T1');
  });

  it('does nothing when the placeholder is picked', () => {
    const onChange = render('S9 T1');
    pick(source(), '');
    expect(onChange).not.toHaveBeenCalled();
  });
});
