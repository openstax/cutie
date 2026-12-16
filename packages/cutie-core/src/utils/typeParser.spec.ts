import { describe, expect, it } from 'vitest';
import {
  canonicalValue,
  formatFloatLexical,
  formatValue,
  isReadableValue,
  parseFloatLexical,
  parseInteger,
  parseLexical,
  parseNumber,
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

describe('parseValue', () => {
  describe.each(['float', 'duration'])('%s', (baseType) => {
    it.each([
      ['INF', Infinity],
      ['-INF', -Infinity],
      ['NaN', NaN],
    ])('reads %j as %d', (text, expected) => {
      expect(parseValue(text, baseType)).toBe(expected);
    });

    // Only XML whitespace is trimmed
    it.each(['1.5abc', 'Infinity', '0x10', '\u00a0INF'])('throws for %j', (text) => {
      expect(() => parseValue(text, baseType)).toThrow(`isn't a valid ${baseType}`);
    });
  });

  it.each([
    ['integer', '2.5'],
    ['integer', '2.0'],
    ['integer', '1e3'],
    ['integer', '3abc'],
    ['boolean', 'yes'],
    ['boolean', 'TRUE'],
    ['point', '10.5 20'],
    ['point', '10'],
  ])('throws for the %s %j', (baseType, text) => {
    expect(() => parseValue(text, baseType)).toThrow(`"${text}" isn't a valid ${baseType}`);
  });

  it('quotes the text without XML whitespace padding, keeping a no-break space', () => {
    expect(() => parseValue(' \n2\u00a0 ', 'integer')).toThrow('"2\u00a0" isn\'t a valid integer');
    expect(() => parseValue('\u00a0', 'float')).toThrow('"\u00a0" isn\'t a valid float');
  });

  it.each(['pair', 'directedPair'])('throws for a %s that isn\'t one', (baseType) => {
    expect(() => parseValue(' A ', baseType)).toThrow(`"A" isn't a valid ${baseType}`);
  });

  it.each(['identifier', 'boolean', 'integer', 'float', 'duration', 'point', 'pair', 'directedPair'])(
    'reads empty %s text as NULL',
    (baseType) => {
      expect(parseValue('', baseType)).toBeNull();
      expect(parseValue(' \n ', baseType)).toBeNull();
    }
  );

  it.each(['uri', 'file', 'unknown'])('trims %s text', (baseType) => {
    expect(parseValue(' https://example.com/a ', baseType)).toBe('https://example.com/a');
  });

  it('trims strings, keeping an empty one', () => {
    expect(parseValue(' x ', 'string')).toBe('x');
    expect(parseValue(' ', 'string')).toBe('');
  });
});

describe('parseLexical', () => {
  it.each([
    ['boolean', ' true ', true],
    ['boolean', '1', true],
    ['boolean', 'false', false],
    ['boolean', '0', false],
    ['integer', '+02', 2],
    ['float', 'INF', Infinity],
    ['identifier', ' A ', 'A'],
    ['pair', 'B  A', 'A B'],
    ['directedPair', 'B  A', 'B A'],
    ['point', ' +10\t020 ', '10 20'],
    ['point', '-1 0', '-1 0'],
    ['string', ' x ', ' x '],
  ])('reads the %s %j as %j', (baseType, text, expected) => {
    expect(parseLexical(text, baseType)).toBe(expected);
  });

  it.each([
    ['boolean', 'yes'],
    ['integer', '2.5'],
    ['float', '1.5abc'],
    ['duration', 'PT30S'],
    ['pair', 'A'],
    ['directedPair', 'A B C'],
    ['point', '10,20'],
    ['point', '1 2 3'],
    ['point', ''],
  ])('gives null for the %s %j', (baseType, text) => {
    expect(parseLexical(text, baseType)).toBeNull();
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

describe('canonicalValue', () => {
  it.each([
    [' \t A\r\n', 'identifier', 'A'],
    ['\u00a0A', 'identifier', '\u00a0A'],
    ['B  A', 'pair', 'A B'],
    [' C B A ', 'pair', 'C B A'],
    ['B  A', 'directedPair', 'B A'],
    [' A G1 junk ', 'directedPair', 'A G1 junk'],
    ['10  20', 'point', '10 20'],
    ['10.5 20', 'point', '10.5 20'],
    ['1', 'boolean', '1'],
    [' x  y ', 'string', ' x  y '],
  ])('gives %j as a %s the form %j', (text, baseType, expected) => {
    expect(canonicalValue(text, baseType)).toBe(expected);
  });
});

describe('isReadableValue', () => {
  it.each([
    ['integer', '+02'], ['integer', ''], ['integer', ' '], ['float', 'INF'], ['boolean', '1'], ['point', '1  2'], ['string', '\u00a0'],
  ])('accepts the %s %j', (baseType, text) => {
    expect(isReadableValue(text, baseType)).toBe(true);
  });

  it.each([
    ['integer', '2.5'], ['integer', '\u00a0'], ['integer', '2\u00a0'], ['float', '\u00a0'], ['boolean', 'yes'], ['point', '10'],
  ])('rejects the %s %j', (baseType, text) => {
    expect(isReadableValue(text, baseType)).toBe(false);
  });
});
