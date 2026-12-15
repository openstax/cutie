import { describe, expect, it } from 'vitest';
import { minAboveMaxError, readSavedCount } from './countLimits.js';

describe('readSavedCount', () => {
  it('reads whole numbers 0 or more', () => {
    expect(readSavedCount('0')).toBe(0);
    expect(readSavedCount('3')).toBe(3);
    expect(readSavedCount('1e2')).toBe(100);
  });

  it('reads empty and missing values as null', () => {
    expect(readSavedCount('')).toBeNull();
    expect(readSavedCount(undefined)).toBeNull();
  });

  it('reads values that aren\'t a whole number 0 or more as null', () => {
    expect(readSavedCount('-1')).toBeNull();
    expect(readSavedCount('1.5')).toBeNull();
    expect(readSavedCount('abc')).toBeNull();
  });
});

describe('minAboveMaxError', () => {
  const check = (min: string | undefined, max: string | undefined, maxDefault = 1) =>
    minAboveMaxError({ min, max, maxDefault, minLabel: 'Min Choices', maxLabel: 'Max Choices' });

  it('gives no error when min is no more than max', () => {
    expect(check('2', '2')).toBeUndefined();
    expect(check('1', '3')).toBeUndefined();
  });

  it('flags a min above max', () => {
    expect(check('3', '2')).toBe('Min Choices must be no more than Max Choices (2).');
  });

  it('uses maxDefault for a missing or empty max', () => {
    expect(check('2', undefined)).toBe('Min Choices must be no more than Max Choices (1, the default).');
    expect(check('2', '')).toBe('Min Choices must be no more than Max Choices (1, the default).');
    expect(check('2', undefined, 0)).toBeUndefined();
    expect(check('2', '', 0)).toBeUndefined();
  });

  it('treats a max of 0 as no limit', () => {
    expect(check('5', '0')).toBeUndefined();
  });

  it('skips a missing or unreadable min, and an unreadable max', () => {
    expect(check(undefined, '1')).toBeUndefined();
    expect(check('', '1')).toBeUndefined();
    expect(check('abc', '1')).toBeUndefined();
    expect(check('3', '-1')).toBeUndefined();
    expect(check('3', 'abc')).toBeUndefined();
  });
});
