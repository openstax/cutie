import { describe, expect, it } from 'vitest';
import {
  canonicalValue,
  normalizeDirectedPair,
  normalizePair,
  parseInteger,
  parseNumber,
  splitDirectedPair,
} from './typeParser.js';

describe('parseNumber', () => {
  it.each([
    ['2', 2],
    [' 2.5 ', 2.5],
    ['+1', 1],
    ['-.5', -0.5],
    ['5.', 5],
    ['1E3', 1000],
  ])('parses the decimal number %j', (text, expected) => {
    expect(parseNumber(text)).toBe(expected);
  });

  it.each(['', '  ', '-', '1e', '0x10', '0b11', '1abc', 'Infinity', 'INF', 'NaN', '1e999'])(
    'rejects %j',
    (text) => {
      expect(parseNumber(text)).toBeNull();
    }
  );
});

describe('parseInteger', () => {
  it.each([
    ['3', 3],
    ['+3', 3],
    ['-3', -3],
    [' 3 ', 3],
    ['\t-2\n', -2],
    ['007', 7],
  ])('parses the integer %j', (text, expected) => {
    expect(parseInteger(text)).toBe(expected);
  });

  it.each(['', '  ', '+', '-', '3.0', '1e2', '3 4', '+-3', '\u00a03', 'I'])('rejects %j', (text) => {
    expect(parseInteger(text)).toBeNull();
  });
});

describe('splitDirectedPair', () => {
  it.each(['A G1', ' A\tG1 ', 'A  G1'])('splits %j into its source and target', (text) => {
    expect(splitDirectedPair(text)).toEqual({ source: 'A', target: 'G1' });
  });

  it.each(['', '   ', 'A', 'A G1 junk', 'A\u00a0G1'])('returns null for %j, which isn\'t two identifiers', (text) => {
    expect(splitDirectedPair(text)).toBeNull();
  });
});

describe('normalizePair', () => {
  it.each([
    [' B \t A ', 'A B'],
    ['A B', 'A B'],
    [' C B A ', 'C B A'],
  ])('normalizes %j to %j', (text, expected) => {
    expect(normalizePair(text)).toBe(expected);
  });
});

describe('normalizeDirectedPair', () => {
  it.each([
    [' A \t G1 ', 'A G1'],
    ['G1 A', 'G1 A'],
    [' A G1 junk ', 'A G1 junk'],
  ])('normalizes %j to %j', (text, expected) => {
    expect(normalizeDirectedPair(text)).toBe(expected);
  });
});

describe('canonicalValue', () => {
  it.each([
    ['B  A', 'pair', 'A B'],
    ['B  A', 'directedPair', 'B A'],
    [' x  y ', 'string', ' x  y '],
  ])('gives %j as a %s the form %j', (text, baseType, expected) => {
    expect(canonicalValue(text, baseType)).toBe(expected);
  });
});
