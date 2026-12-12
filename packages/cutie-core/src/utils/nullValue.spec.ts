import { describe, expect, test } from 'vitest';
import { isNullValue } from './nullValue.js';

describe('isNullValue', () => {
  test.each([null, undefined, '', [], {}])('%j is NULL', (value) => {
    expect(isNullValue(value)).toBe(true);
  });

  test.each([0, false, 'a', [null], ['a'], { a: 1 }])('%j is not NULL', (value) => {
    expect(isNullValue(value)).toBe(false);
  });
});
