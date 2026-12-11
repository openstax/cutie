/* spell-checker: ignore aeiou xyza */
import { describe, expect, it } from 'vitest';
import { matchesPatternMask } from './patternMask.js';

describe('matchesPatternMask', () => {
  it('matches a value the pattern covers whole', () => {
    expect(matchesPatternMask('[0-9]+', '123')).toBe(true);
  });

  it('rejects a value the pattern matches only in part', () => {
    expect(matchesPatternMask('[0-9]+', 'abc1')).toBe(false);
    expect(matchesPatternMask('[0-9]+', '1abc')).toBe(false);
  });

  it('anchors every alternative', () => {
    expect(matchesPatternMask('yes|no', 'no')).toBe(true);
    expect(matchesPatternMask('yes|no', 'yesterday')).toBe(false);
  });

  it('treats ^ and $ as ordinary characters', () => {
    expect(matchesPatternMask('^\\d{3}$', '123')).toBe(false);
    expect(matchesPatternMask('^\\d{3}$', '^123$')).toBe(true);
  });

  it('supports XML Schema character class subtraction', () => {
    expect(matchesPatternMask('[a-z-[aeiou]]+', 'xyz')).toBe(true);
    expect(matchesPatternMask('[a-z-[aeiou]]+', 'xyza')).toBe(false);
  });
});
