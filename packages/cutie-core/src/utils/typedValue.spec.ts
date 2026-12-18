import { describe, expect, test } from 'vitest';
import { decodeValue, encodeValue, isBaseType, submittedNumberTexts, TypedValueError } from './typedValue.js';

const overTheWire = (typed: unknown): unknown => JSON.parse(JSON.stringify(typed));

/** Each base type's plain values, with their typed forms */
const VALUES: [string, unknown, unknown][] = [
  ['boolean', true, true],
  ['boolean', false, false],
  ['integer', 123, 123],
  ['integer', 0, 0],
  ['integer', Infinity, 'INF'],
  ['integer', -Infinity, '-INF'],
  ['float', 23.23, 23.23],
  ['float', Infinity, 'INF'],
  ['float', -Infinity, '-INF'],
  ['float', NaN, 'NaN'],
  ['duration', 90.5, 'PT90.5S'],
  ['duration', 0, 'PT0S'],
  ['duration', -5, '-PT5S'],
  ['duration', 1.25e-7, 'PT0.000000125S'],
  ['duration', 1.5e21, 'PT1500000000000000000000S'],
  ['duration', Infinity, 'INF'],
  ['string', ' two words ', ' two words '],
  ['string', 'INF', 'INF'],
  ['identifier', 'A', 'A'],
  ['uri', 'file:///somewhere.txt', 'file:///somewhere.txt'],
  ['point', '10 -20', [10, -20]],
  ['pair', 'A B', ['A', 'B']],
  ['directedPair', 'B A', ['B', 'A']],
];

describe('a value survives JSON', () => {
  test.each(VALUES)('single %s %s', (baseType, value, json) => {
    const type = { cardinality: 'single', baseType };
    const typed = encodeValue(value, type);
    expect(typed).toEqual({ base: { [baseType]: json } });
    expect(decodeValue(overTheWire(typed), type)).toEqual(value);
  });

  test.each(VALUES)('multiple and ordered %s %s', (baseType, value, json) => {
    for (const cardinality of ['multiple', 'ordered']) {
      const typed = encodeValue([value, value], { cardinality, baseType });
      expect(typed).toEqual({ list: { [baseType]: [json, json] } });
      expect(decodeValue(overTheWire(typed), { cardinality, baseType })).toEqual([value, value]);
    }
  });

  test('record, each field with its own type', () => {
    const type = { cardinality: 'record', baseType: null };
    const record = Object.fromEntries([
      ...VALUES.map(([baseType, value], index) => [`f${index}`, { baseType, value }]),
      ['empty', null],
    ]);
    const typed = encodeValue(record, type);
    expect(typed).toEqual({
      record: [
        ...VALUES.map(([baseType, , json], index) => ({ name: `f${index}`, base: { [baseType]: json } })),
        { name: 'empty', base: null },
      ],
    });
    expect(decodeValue(overTheWire(typed), type)).toEqual(record);
  });

  test.each([
    ['single', { base: null }, ['', null]],
    ['multiple', { list: null }, [[], null]],
    ['ordered', { list: null }, [[], null]],
    ['record', { record: null }, [{}, null]],
  ])('NULL of %s cardinality', (cardinality, typed, values) => {
    const type = { cardinality, baseType: cardinality === 'record' ? null : 'string' };
    for (const value of values) expect(encodeValue(value, type)).toEqual(typed);
    expect(decodeValue(typed, type)).toBeNull();
  });
});

// QTI 3 Information Model §2.2.2: empty strings and containers are NULL
test.each([
  ['single', 'string', { base: { string: '' } }, null],
  ['multiple', 'string', { list: { string: [] } }, null],
  ['multiple', 'string', { list: { string: [''] } }, null],
  ['multiple', 'string', { list: { string: ['a', ''] } }, ['a']],
  ['record', null, { record: [] }, null],
  ['record', null, { record: [{ name: 'x', base: { string: '' } }] }, { x: null }],
])('reads empty values as NULL: %s %s %j', (cardinality, baseType, typed, expected) => {
  expect(decodeValue(typed, { cardinality, baseType })).toEqual(expected);
});

test.each([
  ['identifier', ' A ', 'A'],
  ['pair', ['B', ' A '], 'A B'],
  ['directedPair', ['B', ' A '], 'B A'],
])('reads a %s in canonical form', (baseType, json, expected) => {
  expect(decodeValue({ base: { [baseType]: json } }, { cardinality: 'single', baseType })).toBe(expected);
});

describe('a number as text', () => {
  const type = (baseType: string, cardinality = 'single') => ({ cardinality, baseType });

  test.each([
    ['float', '2.50', 2.5],
    ['float', '-.5', -0.5],
    ['float', '1e3', 1000],
    ['float', 'INF', Infinity],
    ['float', 'NaN', NaN],
    ['integer', '150', 150],
    ['integer', '+007', 7],
    ['integer', '-INF', -Infinity],
  ])('reads %s text %j', (baseType, text, expected) => {
    expect(decodeValue({ base: { [baseType]: text } }, type(baseType))).toBe(expected);
    expect(decodeValue({ list: { [baseType]: [text, 1] } }, type(baseType, 'multiple'))).toEqual([expected, 1]);
  });

  test.each([
    ['single', { base: { float: '2.50' } }, ['2.50']],
    ['single', { base: { float: 2.5 } }, ['2.5']],
    ['single', { base: { integer: 'INF' } }, ['INF']],
    ['multiple', { list: { integer: ['150', 7] } }, ['150', '7']],
    ['single', { base: null }, []],
  ])('gives the text of %s %j', (cardinality, typed, texts) => {
    const baseType = JSON.stringify(typed).includes('integer') ? 'integer' : 'float';
    expect(submittedNumberTexts(typed, type(baseType, cardinality))).toEqual(texts);
  });

  test('has no text for a type that is its own text', () => {
    expect(submittedNumberTexts({ base: { string: 'a' } }, type('string'))).toBeNull();
  });
});

test('reads the days, hours and minutes of a duration', () => {
  const type = { cardinality: 'single', baseType: 'duration' };
  expect(decodeValue({ base: { duration: 'P20DT4H30M25S' } }, type)).toBe(20 * 86400 + 4 * 3600 + 30 * 60 + 25);
  expect(decodeValue({ base: { duration: 'PT1M' } }, type)).toBe(60);
});

describe('what is refused', () => {
  test.each<[string, unknown]>([
    ['boolean', 'true'],
    ['boolean', 1],
    ['integer', 2.5],
    ['integer', '2.0'],
    ['integer', '150.0'],
    ['integer', '1e3'],
    ['integer', ' 2'],
    ['integer', '2 '],
    ['integer', ''],
    ['integer', 'NaN'],
    ['integer', Infinity],
    ['float', ' 2.5'],
    ['float', '2.5\n'],
    ['float', '\t2.5'],
    ['float', '2,5'],
    ['float', '9.8 m/s'],
    ['float', Infinity],
    ['float', 'Infinity'],
    ['duration', 30],
    ['duration', '30'],
    ['duration', 'P'],
    ['duration', 'PT1e-7S'],
    ['duration', 'PT'],
    ['duration', 'P1DT'],
    ['duration', 'P2W'],
    ['duration', 'P10Y3M20DT4H30M25S'],
    ['string', 1],
    ['string', null],
    ['identifier', ['A']],
    ['uri', {}],
    ['point', '10 20'],
    ['point', [10]],
    ['point', [10, 2.5]],
    ['point', [10, 20, 30]],
    ['pair', 'A B'],
    ['pair', ['A B']],
    ['pair', ['A B', 'C']],
    ['directedPair', ['A', '']],
    ['directedPair', ['A B', '']],
    ['file', { data: '', mime: 'text/plain' }],
  ])('%s content %j, alone or in a list', (baseType, json) => {
    expect(() => decodeValue({ base: { [baseType]: json } }, { cardinality: 'single', baseType })).toThrow(TypedValueError);
    expect(() => decodeValue({ list: { [baseType]: [json] } }, { cardinality: 'multiple', baseType })).toThrow(TypedValueError);
  });

  test.each<[string, unknown]>([
    ['single', undefined],
    ['single', null],
    ['single', 'A'],
    ['single', ['A']],
    ['single', {}],
    ['single', { base: undefined }],
    ['single', { base: 'A' }],
    ['single', { base: {} }],
    ['single', { base: { string: 'A' } }],
    ['single', { base: { identifier: 'A', string: 'A' } }],
    ['single', { base: { identifier: 'A' }, list: null }],
    ['single', { list: null }],
    ['single', { list: { identifier: ['A'] } }],
    ['multiple', { base: null }],
    ['multiple', { list: { identifier: 'A' } }],
    ['multiple', { list: ['A'] }],
    ['multiple', { list: { identifier: ['A', null] } }],
    ['record', { base: null }],
    ['record', { record: {} }],
    ['record', { record: ['x'] }],
    ['record', { record: [null] }],
    ['record', { record: [{ name: 'x' }] }],
    ['record', { record: [{ base: null }] }],
    ['record', { record: [{ name: 'x', base: { list: null } }] }],
    ['record', { record: [{ name: 'x', base: null, list: null }] }],
    ['record', { record: [{ name: 'x', base: null }, { name: 'x', base: null }] }],
  ])('for %s cardinality, %j', (cardinality, typed) => {
    const baseType = cardinality === 'record' ? null : 'identifier';
    expect(() => decodeValue(typed, { cardinality, baseType })).toThrow(TypedValueError);
  });

  test('a single value for a multiple one, naming the cardinality', () => {
    const type = { cardinality: 'multiple', baseType: 'identifier' };
    expect(() => decodeValue(encodeValue('A', type), type)).toThrow('expected a value of multiple cardinality, as {"list": {"identifier": [...]}}');
  });

  // encodeValue leaves the checking to decodeValue, except for a value that isn't in the plain form of its base type
  test.each<[string, string, unknown]>([
    ['single', 'integer', 2.5],
    ['single', 'integer', NaN],
    ['single', 'point', 'A B'],
    ['single', 'point', '10 '],
    ['single', 'point', ' 10'],
    ['single', 'point', '0x10 1'],
    ['single', 'file', 'text'],
    ['multiple', 'identifier', 'A'],
    ['multiple', 'float', 5],
  ])('a %s %s variable holding %j', (cardinality, baseType, value) => {
    const type = { cardinality, baseType };
    expect(() => decodeValue(encodeValue(value, type), type)).toThrow(TypedValueError);
  });

  test.each<[string, string | null, unknown]>([
    ['single', 'integer', '2'],
    ['single', 'integer', 'INF'],
    ['single', 'float', 'INF'],
    ['single', 'float', [1, 2]],
    ['single', 'duration', 'PT5S'],
    ['single', 'boolean', 'true'],
    ['single', 'string', 2],
    ['single', 'identifier', ['A']],
    ['single', 'pair', ['A', 'B']],
    ['single', 'pair', ['A B']],
    ['single', 'pair', { a: { baseType: 'string', value: 'A B' } }],
    ['single', 'directedPair', ['A B']],
    ['single', 'point', [10, 20]],
    ['single', 'point', ['10 20']],
    ['multiple', 'float', [1, 'a']],
    ['multiple', 'float', ['INF']],
    ['multiple', 'pair', [['A B']]],
    ['multiple', 'point', [['10 20']]],
    ['ordered', 'directedPair', [['A', 'B']]],
    ['record', null, 'hey'],
    ['record', null, 5],
    ['record', null, ['A']],
    ['record', null, { x: { baseType: 'float', value: 'INF' } }],
    ['record', null, { x: { baseType: 'pair', value: ['A B'] } }],
  ])('a %s %s variable holding %j is refused when encoded', (cardinality, baseType, value) => {
    const type = { cardinality, baseType: cardinality === 'record' ? null : baseType };
    expect(() => encodeValue(value, type)).toThrow(TypedValueError);
  });

  test('says which value and type it refused', () => {
    expect(() => encodeValue('INF', { cardinality: 'single', baseType: 'float' })).toThrow('"INF" isn\'t a valid float');
  });
});

// QTI 3 Information Model Table 8.13
test('knows the base types', () => {
  const baseTypes = ['boolean', 'directedPair', 'duration', 'file', 'float', 'identifier', 'integer', 'pair', 'point', 'string', 'uri'];
  expect(baseTypes.filter((baseType) => !isBaseType(baseType))).toEqual([]);
  expect([null, '', 'Float', 'intOrIdentifier', 'toString'].filter(isBaseType)).toEqual([]);
});
