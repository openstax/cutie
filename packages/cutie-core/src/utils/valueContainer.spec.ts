import { DOMParser } from '@xmldom/xmldom';
import { describe, expect, test } from 'vitest';
import { createValueContainer, readValueContainer } from './valueContainer.js';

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
  });

  test('returns undefined without the container', () => {
    const doc = new DOMParser().parseFromString('<qti-outcome-declaration cardinality="single" base-type="integer"/>', 'text/xml');
    expect(readValueContainer(doc.documentElement as unknown as Element, 'qti-default-value')).toBeUndefined();
  });
});
