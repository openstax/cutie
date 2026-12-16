import { describe, expect, it } from 'vitest';
import type { XmlNode } from '../serialization/xmlNode.js';
import { getHighestEntry, getMapping, readMappingValue, updateMapping, updateMappingMetadata } from './mappingDeclaration.js';

const declaration = (
  mappingAttributes: Record<string, string>,
  entries: Record<string, string>[] = [],
): XmlNode => ({
  tagName: 'qti-response-declaration',
  attributes: { identifier: 'RESPONSE', cardinality: 'single', 'base-type': 'string' },
  children: [{
    tagName: 'qti-mapping',
    attributes: mappingAttributes,
    children: entries.map((attributes) => ({ tagName: 'qti-map-entry', attributes, children: [] })),
  }],
});

/** A mapping's attributes, and each of its entries' */
const attributesOf = (decl: XmlNode) => {
  const mapping = decl.children[0] as XmlNode;
  return { mapping: mapping.attributes, entries: mapping.children.map((entry) => (entry as XmlNode).attributes) };
};

/** Read the mapping, change one entry's points, and write it all back, as a panel does */
const editPoints = (decl: XmlNode, index: number, mappedValue: string) => {
  const { metadata, entries } = getMapping(decl)!;
  return updateMapping(decl, metadata, entries.map((entry, i) => i === index ? { ...entry, mappedValue } : entry));
};

describe('getMapping', () => {
  it('returns each value as written', () => {
    const { metadata, entries } = getMapping(declaration(
      { 'default-value': 'INF', 'lower-bound': '-INF', 'upper-bound': '1.50' },
      [
        { 'map-key': 'a', 'mapped-value': '1e2', 'case-sensitive': '1' },
        { 'map-key': '', 'mapped-value': '1.5abc' },
      ],
    ))!;
    expect(metadata).toEqual({ defaultValue: 'INF', lowerBound: '-INF', upperBound: '1.50' });
    expect(entries).toEqual([
      { mapKey: 'a', mappedValue: '1e2', caseSensitive: '1' },
      { mapKey: '', mappedValue: '1.5abc', caseSensitive: undefined },
    ]);
  });

  it('gives undefined for absent attributes', () => {
    const { metadata, entries } = getMapping(declaration({}, [{}]))!;
    expect(metadata).toStrictEqual({ defaultValue: undefined, lowerBound: undefined, upperBound: undefined });
    expect(entries).toStrictEqual([{ mapKey: undefined, mappedValue: undefined, caseSensitive: undefined }]);
  });
});

describe('updateMapping', () => {
  it('changes only the edited value', () => {
    const mapping = { 'upper-bound': '1.50', 'default-value': 'INF', 'lower-bound': 'INF' };
    const entries: Record<string, string>[] = [
      { 'map-key': 'a', 'mapped-value': '1.5abc', 'case-sensitive': '1' },
      { 'map-key': 'b', 'mapped-value': '-INF' },
      { 'map-key': 'c', 'mapped-value': '1e2' },
    ];
    const saved = attributesOf(editPoints(declaration(mapping, entries), 2, '3'));
    expect(saved).toEqual({
      mapping,
      entries: [entries[0], entries[1], { 'map-key': 'c', 'mapped-value': '3' }],
    });
    expect(Object.keys(saved.mapping)).toEqual(Object.keys(mapping));
  });

  it('keeps absent attributes absent', () => {
    const entries: Record<string, string>[] = [{ 'mapped-value': '1' }, { 'map-key': 'b' }, { 'map-key': 'c', 'mapped-value': '1' }];
    expect(attributesOf(editPoints(declaration({}, entries), 2, '3'))).toEqual({
      mapping: {},
      entries: [entries[0], entries[1], { 'map-key': 'c', 'mapped-value': '3' }],
    });
  });
});

describe('updateMappingMetadata', () => {
  it('removes only the attribute cleared, and adds no default-value', () => {
    const decl = declaration({ 'lower-bound': '0', 'upper-bound': 'INF' });
    const saved = updateMappingMetadata(decl, { ...getMapping(decl)!.metadata, lowerBound: undefined });
    expect(attributesOf(saved).mapping).toEqual({ 'upper-bound': 'INF' });
  });
});

describe('readMappingValue', () => {
  it('reads values as xs:double, and gives null for anything else', () => {
    expect(readMappingValue('INF')).toBe(Infinity);
    expect(readMappingValue(' 2 ')).toBe(2);
    expect(readMappingValue('1.5abc')).toBeNull();
    expect(readMappingValue('')).toBeNull();
    expect(readMappingValue(undefined)).toBeNull();
  });
});

describe('getHighestEntry', () => {
  it.each([
    { name: 'ranks NaN lowest', values: ['NaN', '1', '3'], highest: 2 },
    { name: 'ranks unreadable values lowest', values: ['1.5abc', undefined, '-INF'], highest: 2 },
    { name: 'keeps the first of a tie', values: ['1', '3', '3.0'], highest: 1 },
    { name: 'gives the first when none is a number', values: ['NaN', '1.5abc'], highest: 0 },
  ])('$name', ({ values, highest }) => {
    const entries = values.map((mappedValue, i) => ({ mapKey: `key${i}`, mappedValue }));
    expect(getHighestEntry(entries)).toBe(entries[highest]);
  });

  it('gives undefined for no entries', () => {
    expect(getHighestEntry([])).toBeUndefined();
  });
});
