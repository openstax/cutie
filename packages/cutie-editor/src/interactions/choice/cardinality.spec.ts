import { describe, expect, it } from 'vitest';
import { choiceCardinality } from './cardinality.js';

describe('choiceCardinality', () => {
  it.each([
    ['1', 0, 'single'],
    ['1', 1, 'single'],
    ['1', 2, 'multiple'],
    ['0', 0, 'multiple'],
    ['3', 1, 'multiple'],
  ] as const)('max-choices %s with %i correct values is %s', (maxChoices, correctCount, expected) => {
    expect(choiceCardinality(maxChoices, correctCount)).toBe(expected);
  });
});
