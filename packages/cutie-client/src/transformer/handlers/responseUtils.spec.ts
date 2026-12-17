import { describe, expect, it } from 'vitest';
import { getResponseCardinality, numberConstraint, typedFieldResponse, typedResponse } from './responseUtils.js';

function declare(attributes: string, baseType = 'string'): Document {
  return new DOMParser().parseFromString(
    `<qti-response-declaration identifier="R1" base-type="${baseType}" ${attributes}></qti-response-declaration>`,
    'text/html'
  );
}

const undeclared = new DOMParser().parseFromString('<p></p>', 'text/html');

describe('getResponseCardinality', () => {
  it('reads the declared cardinality', () => {
    expect(getResponseCardinality(declare('cardinality="ordered"'), 'R1')).toBe('ordered');
  });

  it('is single when the attribute or the declaration is missing', () => {
    expect(getResponseCardinality(declare(''), 'R1')).toBe('single');
    expect(getResponseCardinality(undeclared, 'R1')).toBe('single');
    expect(getResponseCardinality(null, 'R1')).toBe('single');
  });
});

describe('typedResponse', () => {
  it.each(['multiple', 'ordered'])('gives a list for a %s response, even for one value', (cardinality) => {
    const doc = declare(`cardinality="${cardinality}"`);
    expect(typedResponse(doc, 'R1', ['a'])).toEqual({ list: { string: ['a'] } });
    expect(typedResponse(doc, 'R1', ['b', 'a'])).toEqual({ list: { string: ['b', 'a'] } });
    expect(typedResponse(doc, 'R1', [])).toEqual({ list: null });
  });

  it.each([
    ['a single response', declare('cardinality="single"')],
    ['a declaration without a cardinality', declare('')],
    ['an undeclared response', undeclared],
  ])('gives the one value for %s', (_, doc) => {
    expect(typedResponse(doc, 'R1', ['a'])).toEqual({ base: { string: 'a' } });
    expect(typedResponse(doc, 'R1', [])).toEqual({ base: null });
  });

  it('gives the NULL of a record for no values', () => {
    expect(typedResponse(declare('cardinality="record"'), 'R1', [])).toEqual({ record: null });
  });

  it('keeps several values for a single response, rather than dropping any', () => {
    expect(typedResponse(declare('cardinality="single"'), 'R1', ['a', 'b'])).toEqual({ list: { string: ['a', 'b'] } });
  });

  it.each<[string, string, unknown]>([
    ['identifier', 'A', 'A'],
    ['directedPair', 'A G1', ['A', 'G1']],
    ['pair', 'A B', ['A', 'B']],
    ['integer', '-12', '-12'],
    ['integer', '+007', '+007'],
    ['integer', '150.0', '150'],
    ['integer', '1e3', '1000'],
    ['integer', '1e21', '1000000000000000000000'],
    ['float', '2.50', '2.50'],
    ['float', '1e3', '1e3'],
    ['float', '.5', '.5'],
  ])('types a value as %s', (baseType, text, value) => {
    expect(typedResponse(declare('', baseType), 'R1', [text])).toEqual({ base: { [baseType]: value } });
    expect(typedResponse(declare('cardinality="multiple"', baseType), 'R1', [text])).toEqual({ list: { [baseType]: [value] } });
  });

  it('sends text that is not a number as text, for core to reject', () => {
    expect(typedResponse(declare('', 'float'), 'R1', ['9.8 m/s'])).toEqual({ base: { string: '9.8 m/s' } });
    expect(typedResponse(declare('cardinality="multiple"', 'integer'), 'R1', ['2', '2.5'])).toEqual({ list: { string: ['2', '2.5'] } });
    expect(typedResponse(declare('', 'float'), 'R1', ['A'])).toEqual({ base: { string: 'A' } });
  });

  it('sends a type no interaction collects as text, for core to reject', () => {
    expect(typedResponse(declare('', 'duration'), 'R1', ['30'])).toEqual({ base: { string: '30' } });
  });
});

describe('typedFieldResponse', () => {
  it('has no value for no text or an empty string', () => {
    expect(typedFieldResponse(declare('', 'float'), 'R1', null)).toEqual({ base: null });
    expect(typedFieldResponse(declare('', 'string'), 'R1', '')).toEqual({ base: null });
  });

  it('types text as the response is declared', () => {
    expect(typedFieldResponse(declare('', 'float'), 'R1', '2.5')).toEqual({ base: { float: '2.5' } });
    expect(typedFieldResponse(declare('', 'string'), 'R1', '9.8 m/s')).toEqual({ base: { string: '9.8 m/s' } });
  });

  it('reads a half-typed number as NULL', () => {
    expect(typedFieldResponse(declare('', 'float'), 'R1', '1e')).toEqual({ base: null });
    expect(typedFieldResponse(declare('', 'integer'), 'R1', '2.5')).toEqual({ base: null });
  });
});

describe('numberConstraint', () => {
  const isMet = (baseType: string, text: string) => numberConstraint(declare('', baseType), 'R1')?.isMet(text);

  it('is only for a numeric response', () => {
    expect(numberConstraint(declare(''), 'R1')).toBeNull();
    expect(numberConstraint(undeclared, 'R1')).toBeNull();
  });

  it.each(['', '3', '+3', '-3', '150.0', '3.', '1e3', '1.5e1', '0'])('takes %j as a whole number', (text) => {
    expect(isMet('integer', text)).toBe(true);
    expect(isMet('float', text)).toBe(true);
  });

  it.each(['2.5', '1e-1', '.5'])('takes %j as a number but not a whole one', (text) => {
    expect(isMet('integer', text)).toBe(false);
    expect(isMet('float', text)).toBe(true);
  });

  it.each(['9.8 m/s', '1,000', '0x10', 'INF', 'Infinity', 'NaN', '1e999', '1e', '-', '.'])('does not take %j as a number', (text) => {
    expect(isMet('integer', text)).toBe(false);
    expect(isMet('float', text)).toBe(false);
  });
});
