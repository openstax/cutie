import { describe, expect, it } from 'vitest';
import {
  canonicalValue,
  formatFloatLexical,
  formatValue,
  isNCName,
  normalizeDirectedPair,
  normalizePair,
  parseFloatLexical,
  parseInteger,
  parseNumber,
  parseResponseValue,
  parseValue,
  splitDirectedPair,
  trimXmlWhitespace,
  xmlTokens,
} from './typeParser.js';

describe('trimXmlWhitespace', () => {
  it.each([
    ['', ''],
    [' \t\r\n', ''],
    ['a', 'a'],
    ['\r\n a \t b \n', 'a \t b'],
    [' a  ', ' a '],
  ])('trims %j to %j', (text, expected) => {
    expect(trimXmlWhitespace(text)).toBe(expected);
  });
});

describe('xmlTokens', () => {
  it.each([
    ['', []],
    [' \t\r\n', []],
    ['A', ['A']],
    ['  A \t B\r\nC ', ['A', 'B', 'C']],
    ['A\u00a0B', ['A\u00a0B']],
  ])('splits %j into %j', (text, expected) => {
    expect(xmlTokens(text)).toEqual(expected);
  });
});

describe('parseFloatLexical', () => {
  it.each([
    ['INF', Infinity],
    ['+INF', Infinity],
    ['-INF', -Infinity],
    [' INF\n', Infinity],
    ['NaN', NaN],
    ['1E3', 1000],
    ['-.5', -0.5],
    ['5.', 5],
    ['1e999', Infinity],
  ])('parses %j', (text, expected) => {
    expect(parseFloatLexical(text)).toBe(expected);
  });

  it.each(['', '  ', 'inf', 'Infinity', '-NaN', '+NaN', '1.5abc', '0x10', '1e', '\u00a01'])('rejects %j', (text) => {
    expect(parseFloatLexical(text)).toBeNull();
  });

  // A pattern that backtracks quadratically takes long enough on these to time out
  it.each([
    ['digits', '1'],
    ['spaces', ' '],
  ])('rejects long malformed text: a run of %s', (_name, character) => {
    expect(parseFloatLexical(`1${character.repeat(200_000)}x`)).toBeNull();
  });
});

describe('formatFloatLexical', () => {
  it.each([
    [Infinity, 'INF'],
    [-Infinity, '-INF'],
    [NaN, 'NaN'],
    [1.5, '1.5'],
    [1e21, '1e+21'],
  ])('writes %d as %j', (value, expected) => {
    expect(formatFloatLexical(value)).toBe(expected);
  });

  it.each([Infinity, -Infinity, NaN, 1.5, 1e21, 1e-7])('writes %d in a form parseFloatLexical reads back', (value) => {
    expect(parseFloatLexical(formatFloatLexical(value))).toBe(value);
  });
});

describe('formatValue', () => {
  it.each([
    [1.5, '1.5'],
    [-Infinity, '-INF'],
    ['a', 'a'],
    [true, 'true'],
    [null, 'null'],
    [[1, Infinity, NaN], '1,INF,NaN'],
    [['a', null, 'b'], 'a,,b'],
  ])('writes %o as %s', (value, expected) => {
    expect(formatValue(value)).toBe(expected);
  });
});

describe.each([
  ['parseValue', parseValue],
  ['parseResponseValue', parseResponseValue],
])('%s', (_name, parse) => {
  describe.each(['float', 'duration'])('%s', (baseType) => {
    it.each([
      ['INF', Infinity],
      ['-INF', -Infinity],
      ['NaN', NaN],
      ['1.5abc', NaN],
      ['Infinity', NaN],
      ['0x10', NaN],
      // Only XML whitespace is trimmed
      ['\u00a0INF', NaN],
    ])('reads %j as %d', (text, expected) => {
      expect(parse(text, baseType)).toBe(expected);
    });
  });
});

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

  it.each(['', '  ', '-', '1e', '0x10', '0b11', '1abc', 'Infinity', 'INF', 'NaN', '1e999', '\u00a02'])(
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
    [' \t A\r\n', 'identifier', 'A'],
    ['\u00a0A', 'identifier', '\u00a0A'],
    ['B  A', 'pair', 'A B'],
    ['B  A', 'directedPair', 'B A'],
    [' x  y ', 'string', ' x  y '],
  ])('gives %j as a %s the form %j', (text, baseType, expected) => {
    expect(canonicalValue(text, baseType)).toBe(expected);
  });
});

describe('isNCName', () => {
  it.each(['a', '_x', 'a-b.c1', '\u{E9}', 'a\u{200C}b', '\u{200D}', 'a\u{B7}', 'a\u{301}', '\u{10000}x'])('accepts %j', (text) => {
    expect(isNCName(text)).toBe(true);
  });

  it.each(['', '1a', '-a', '.a', 'a:b', '$float', 'a b', '\u{B7}a', '\u{301}a'])('rejects %j', (text) => {
    expect(isNCName(text)).toBe(false);
  });
});
