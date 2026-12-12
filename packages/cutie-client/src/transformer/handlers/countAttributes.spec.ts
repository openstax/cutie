import { describe, expect, it } from 'vitest';
import { parseCount } from './countAttributes.js';

function element(attrs: string): Element {
  const container = document.createElement('div');
  container.innerHTML = `<span ${attrs}></span>`;
  return container.firstElementChild!;
}

describe('parseCount', () => {
  it('reads a non-negative integer', () => {
    expect(parseCount(element('max-associations="3"'), 'max-associations', 1)).toBe(3);
    expect(parseCount(element('max-associations="0"'), 'max-associations', 1)).toBe(0);
  });

  it('falls back when the attribute is missing', () => {
    expect(parseCount(element(''), 'max-associations', 1)).toBe(1);
  });

  it('falls back when the attribute is negative or not a number', () => {
    expect(parseCount(element('max-associations="-1"'), 'max-associations', 1)).toBe(1);
    expect(parseCount(element('max-associations="abc"'), 'max-associations', 1)).toBe(1);
  });
});
