import { describe, expect, it } from 'vitest';
import { numericWarning } from './numericValues.js';

describe('numericWarning', () => {
  it.each(['2.5', '2.0', '1e3', '3abc', 'INF'])('warns about the integer %j, with a constant message', (text) => {
    expect(numericWarning('integer', text, 'Correct value')).toBe(
      'Correct value must be a whole number with no decimal point or exponent, such as 2 or -2. The question can\'t be used until this is fixed.');
  });

  it.each(['', ' ', '2', '-2', '+02', ' 2 '])('accepts the integer %j', (text) => {
    expect(numericWarning('integer', text, 'Correct value')).toBeUndefined();
  });

  it('warns about a float that isn\'t one', () => {
    expect(numericWarning('float', '9.8 m/s', 'Correct value')).toBe(
      'Correct value must be a number, such as 2 or -0.5. The question can\'t be used until this is fixed.');
    for (const text of ['', '2.5', '1e3', 'INF']) expect(numericWarning('float', text, 'Correct value')).toBeUndefined();
  });

  it('warns about no-break space, which is not whitespace to XML', () => {
    for (const baseType of ['integer', 'float']) {
      expect(numericWarning(baseType, '\u00a0', 'Correct value')).toMatch(/^Correct value must be /);
      expect(numericWarning(baseType, '2\u00a0', 'Correct value')).toMatch(/^Correct value must be /);
    }
  });

  it('never warns for a string', () => {
    expect(numericWarning('string', '2.5abc', 'Correct value')).toBeUndefined();
  });
});
