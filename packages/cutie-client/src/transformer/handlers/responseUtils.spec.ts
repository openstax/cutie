import { describe, expect, it } from 'vitest';
import { getResponseCardinality, toDeclaredShape } from './responseUtils.js';

function declare(attributes: string): Document {
  return new DOMParser().parseFromString(
    `<qti-response-declaration identifier="R1" base-type="string" ${attributes}></qti-response-declaration>`,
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

describe('toDeclaredShape', () => {
  it.each(['multiple', 'ordered'])('gives an array for a %s response, even for one value', (cardinality) => {
    const doc = declare(`cardinality="${cardinality}"`);
    expect(toDeclaredShape(doc, 'R1', ['a'])).toEqual(['a']);
    expect(toDeclaredShape(doc, 'R1', ['b', 'a'])).toEqual(['b', 'a']);
  });

  it.each([
    ['a single response', declare('cardinality="single"')],
    ['a declaration without a cardinality', declare('')],
    ['an undeclared response', undeclared],
  ])('gives the one value for %s', (_, doc) => {
    expect(toDeclaredShape(doc, 'R1', ['a'])).toBe('a');
  });

  it.each(['single', 'multiple', 'ordered'])('gives null for no values of a %s response', (cardinality) => {
    expect(toDeclaredShape(declare(`cardinality="${cardinality}"`), 'R1', [])).toBeNull();
  });

  it('keeps several values for a single response, rather than dropping any', () => {
    expect(toDeclaredShape(declare('cardinality="single"'), 'R1', ['a', 'b'])).toEqual(['a', 'b']);
  });
});
