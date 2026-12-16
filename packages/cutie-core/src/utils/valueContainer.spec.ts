import { DOMParser } from '@xmldom/xmldom';
import { describe, expect, test } from 'vitest';
import { createValueContainer, initialOutcomeValue, readValueContainer } from './valueContainer.js';

describe('createValueContainer', () => {
  test('writes numbers in XSD float lexical form', () => {
    const doc = new DOMParser().parseFromString('<qti-response-declaration/>', 'text/xml');
    const container = createValueContainer(doc as unknown as Document, 'qti-correct-response', [Infinity, -Infinity, NaN, 2]);
    expect(Array.from(container.childNodes).map((value) => value.textContent)).toEqual(['INF', '-INF', 'NaN', '2']);
  });
});

describe('readValueContainer', () => {
  function roundTrip(cardinality: string, baseType: string, value: unknown): unknown {
    const doc = new DOMParser().parseFromString('<qti-response-declaration/>', 'text/xml');
    const declaration = doc.documentElement!;
    declaration.setAttribute('cardinality', cardinality);
    declaration.setAttribute('base-type', baseType);
    declaration.appendChild(createValueContainer(doc as unknown as Document, 'qti-correct-response', value));
    return readValueContainer(declaration as unknown as Element, 'qti-correct-response');
  }

  test('reads back what createValueContainer writes', () => {
    expect(roundTrip('single', 'integer', 4)).toBe(4);
    expect(roundTrip('multiple', 'identifier', ['A', 'B'])).toEqual(['A', 'B']);
    expect(roundTrip('ordered', 'float', [2.5, 1])).toEqual([2.5, 1]);
    expect(roundTrip('multiple', 'boolean', [true, false])).toEqual([true, false]);
    expect(roundTrip('single', 'point', '10 20')).toBe('10 20');
  });

  test('reads NULL members as none', () => {
    expect(roundTrip('single', 'integer', null)).toBeNull();
    expect(roundTrip('multiple', 'integer', [1, null])).toEqual([1]);
    expect(roundTrip('ordered', 'string', [''])).toEqual([]);
  });

  test('returns undefined without the container', () => {
    const doc = new DOMParser().parseFromString('<qti-outcome-declaration cardinality="single" base-type="integer"/>', 'text/xml');
    expect(readValueContainer(doc.documentElement as unknown as Element, 'qti-default-value')).toBeUndefined();
  });
});

describe('initialOutcomeValue', () => {
  function initialValue(attributes: string, content = ''): unknown {
    const xml = `<qti-outcome-declaration ${attributes}>${content}</qti-outcome-declaration>`;
    const doc = new DOMParser().parseFromString(xml, 'text/xml');
    return initialOutcomeValue(doc.documentElement as unknown as Element);
  }

  test('returns the declared default', () => {
    const defaultValue = '<qti-default-value><qti-value>2</qti-value></qti-default-value>';
    expect(initialValue('cardinality="single" base-type="float"', defaultValue)).toBe(2);
    expect(initialValue('cardinality="multiple" base-type="float"', defaultValue)).toEqual([2]);
  });

  test('starts single numeric outcomes without a default at 0', () => {
    expect(initialValue('cardinality="single" base-type="float"')).toBe(0);
    expect(initialValue('cardinality="single" base-type="integer"')).toBe(0);
  });

  test('leaves other outcomes without a default NULL', () => {
    expect(initialValue('cardinality="multiple" base-type="float"')).toBeUndefined();
    expect(initialValue('cardinality="single" base-type="identifier"')).toBeUndefined();
  });
});
