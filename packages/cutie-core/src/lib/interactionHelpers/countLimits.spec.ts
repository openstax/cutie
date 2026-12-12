import { DOMParser } from '@xmldom/xmldom';
import { describe, expect, it } from 'vitest';
import { readCountLimit } from './countLimits.js';

function interaction(attrs: string): Element {
  return new DOMParser().parseFromString(`<qti-choice-interaction ${attrs}/>`, 'text/xml').documentElement as unknown as Element;
}

describe('readCountLimit', () => {
  it('reads the attribute when it is a non-negative integer', () => {
    expect(readCountLimit(interaction('max-choices="3"'), 'max-choices', 1)).toBe(3);
    expect(readCountLimit(interaction('max-choices="0"'), 'max-choices', 1)).toBe(0);
  });

  it('falls back to the default when the attribute is missing', () => {
    expect(readCountLimit(interaction(''), 'max-choices', 1)).toBe(1);
    expect(readCountLimit(interaction(''), 'max-choices', 0)).toBe(0);
  });

  it('falls back to the default when the attribute is negative or not a number', () => {
    expect(readCountLimit(interaction('max-associations="-1"'), 'max-associations', 1)).toBe(1);
    expect(readCountLimit(interaction('max-associations="abc"'), 'max-associations', 1)).toBe(1);
  });
});
