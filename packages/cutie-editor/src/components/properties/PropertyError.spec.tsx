import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { PropertyError } from './PropertyError.js';

// Tell React this environment supports act()
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('PropertyError', () => {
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

  const region = () => container.querySelector<HTMLParagraphElement>('.property-error')!;

  it('renders an empty polite live region when there is no message', () => {
    act(() => root.render(<PropertyError id="err" />));
    expect(region().id).toBe('err');
    expect(region().getAttribute('aria-live')).toBe('polite');
    expect(region().textContent).toBe('');
  });

  it('shows the message when one is passed', () => {
    act(() => root.render(<PropertyError id="err" message="Something is wrong." />));
    expect(region().textContent).toBe('Something is wrong.');
  });
});
