import { describe, expect, it } from 'vitest';
import { pairingsToCorrectValues, parseCorrectPairings } from './correctPairings.js';

describe('parseCorrectPairings', () => {
  it('reads pairs separated by any run of XML whitespace', () => {
    expect(parseCorrectPairings(['A  G1', ' B\tG2\n'])).toEqual(
      new Map([['G1', 'A'], ['G2', 'B']])
    );
  });

  it('skips values that are not exactly two identifiers', () => {
    expect(parseCorrectPairings(['A G1 junk', 'A', ''])).toEqual(new Map());
  });
});

describe('pairingsToCorrectValues', () => {
  it('writes parsed pairs back with one space', () => {
    expect(pairingsToCorrectValues(parseCorrectPairings(['A  G1', 'B G2']))).toEqual([
      'A G1',
      'B G2',
    ]);
  });
});
