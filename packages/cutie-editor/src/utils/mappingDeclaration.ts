import { parseFloatLexical } from '@openstax/cutie-core';
import type { XmlNode } from '../serialization/xmlNode.js';
import { domToXmlNode, findChild, findChildren } from '../serialization/xmlNode.js';

// Re-export for convenience
export { findChild, findChildren } from '../serialization/xmlNode.js';

/**
 * Mapping metadata (attributes on qti-mapping element), as written. Undefined
 * when absent. See readMappingValue for the numbers.
 */
export interface MappingMetadata {
  defaultValue?: string;
  lowerBound?: string;
  upperBound?: string;
}

/**
 * A single map entry's attributes, as written. Undefined when absent, even for
 * the required map-key and mapped-value, so saving never invents one.
 */
export interface MapEntry {
  mapKey?: string;
  mappedValue?: string;
  caseSensitive?: string;
}

/**
 * Full mapping data extracted from a declaration
 */
export interface MappingData {
  metadata: MappingMetadata;
  entries: MapEntry[];
}

/**
 * A mapping value as core reads it, an xs:double, or null when it's absent or
 * isn't one
 */
export function readMappingValue(text?: string): number | null {
  return text === undefined ? null : parseFloatLexical(text);
}

/**
 * The entry with the highest mapped value, the first of any that tie.
 * Unreadable and NaN values rank below every number.
 */
export function getHighestEntry(entries: MapEntry[]): MapEntry | undefined {
  let best = entries[0] as MapEntry | undefined;
  let bestValue: number | null = null;
  for (const entry of entries) {
    const value = readMappingValue(entry.mappedValue);
    if (value === null || Number.isNaN(value)) continue;
    if (bestValue === null || value > bestValue) {
      best = entry;
      bestValue = value;
    }
  }
  return best;
}

/**
 * A copy of some attributes with each of the updates set to its text, or
 * removed when that is undefined
 */
function patchAttributes(
  attributes: Record<string, string>,
  updates: Record<string, string | undefined>
): Record<string, string> {
  const patched = { ...attributes };
  for (const [name, text] of Object.entries(updates)) {
    if (text === undefined) delete patched[name];
    else patched[name] = text;
  }
  return patched;
}

/**
 * Check if a response declaration has a mapping defined
 */
export function hasMapping(decl: XmlNode): boolean {
  return !!findChild(decl, 'qti-mapping');
}

/**
 * Get the mapping element from a declaration
 */
export function getMappingElement(decl: XmlNode): XmlNode | undefined {
  return findChild(decl, 'qti-mapping');
}

/**
 * Extract mapping data from a declaration, keeping each value's text as written
 */
export function getMapping(decl: XmlNode): MappingData | undefined {
  const mapping = findChild(decl, 'qti-mapping');
  if (!mapping) return undefined;

  const metadata: MappingMetadata = {
    defaultValue: mapping.attributes['default-value'],
    lowerBound: mapping.attributes['lower-bound'],
    upperBound: mapping.attributes['upper-bound'],
  };

  const entries = findChildren(mapping, 'qti-map-entry').map((entry): MapEntry => ({
    mapKey: entry.attributes['map-key'],
    mappedValue: entry.attributes['mapped-value'],
    caseSensitive: entry.attributes['case-sensitive'],
  }));

  return { metadata, entries };
}

/**
 * Remove the mapping from a declaration (keeps the declaration itself)
 */
export function removeMapping(decl: XmlNode): XmlNode {
  return {
    tagName: decl.tagName,
    attributes: { ...decl.attributes },
    children: decl.children.filter(
      (c): c is XmlNode => typeof c !== 'string' && c.tagName !== 'qti-mapping'
    ),
  };
}

/**
 * Add an empty mapping to a declaration with default value
 */
export function addEmptyMapping(decl: XmlNode, defaultValue: number = 0): XmlNode {
  const cleanDecl = removeMapping(decl);
  return {
    ...cleanDecl,
    children: [
      ...cleanDecl.children,
      {
        tagName: 'qti-mapping',
        attributes: { 'default-value': String(defaultValue) },
        children: [],
      },
    ],
  };
}

/**
 * Update mapping metadata (default-value, lower-bound, upper-bound), removing
 * the attributes whose value is undefined
 */
export function updateMappingMetadata(decl: XmlNode, metadata: MappingMetadata): XmlNode {
  const mapping = findChild(decl, 'qti-mapping');
  if (!mapping) return decl;

  const newAttributes = patchAttributes(mapping.attributes, {
    'default-value': metadata.defaultValue,
    'lower-bound': metadata.lowerBound,
    'upper-bound': metadata.upperBound,
  });

  const newMapping: XmlNode = {
    tagName: 'qti-mapping',
    attributes: newAttributes,
    children: mapping.children,
  };

  return {
    tagName: decl.tagName,
    attributes: { ...decl.attributes },
    children: decl.children.map(c =>
      typeof c !== 'string' && c.tagName === 'qti-mapping' ? newMapping : c
    ),
  };
}

/**
 * Set all map entries in a mapping (replaces existing entries)
 */
export function setMapEntries(decl: XmlNode, entries: MapEntry[]): XmlNode {
  const mapping = findChild(decl, 'qti-mapping');
  if (!mapping) return decl;

  const entryNodes: XmlNode[] = entries.map(entry => {
    const attributes = patchAttributes({}, {
      'map-key': entry.mapKey,
      'mapped-value': entry.mappedValue,
      'case-sensitive': entry.caseSensitive,
    });
    return {
      tagName: 'qti-map-entry',
      attributes,
      children: [],
    };
  });

  const newMapping: XmlNode = {
    tagName: 'qti-mapping',
    attributes: { ...mapping.attributes },
    children: entryNodes,
  };

  return {
    tagName: decl.tagName,
    attributes: { ...decl.attributes },
    children: decl.children.map(c =>
      typeof c !== 'string' && c.tagName === 'qti-mapping' ? newMapping : c
    ),
  };
}

/**
 * Update mapping with both metadata and entries at once
 */
export function updateMapping(
  decl: XmlNode,
  metadata: MappingMetadata,
  entries: MapEntry[]
): XmlNode {
  // Ensure mapping exists
  let result = hasMapping(decl) ? decl : addEmptyMapping(decl);
  result = updateMappingMetadata(result, metadata);
  result = setMapEntries(result, entries);
  return result;
}

/**
 * A response's declaration in an item document, as delivery reads it
 */
export function getResponseDeclaration(doc: Document, identifier: string): XmlNode | undefined {
  const declaration = Array.from(doc.getElementsByTagName('qti-response-declaration'))
    .find((element) => element.getAttribute('identifier') === identifier);
  return declaration ? domToXmlNode(declaration) : undefined;
}

/**
 * Whether a response's declaration in an item document has a qti-mapping, as
 * delivery reads it
 */
export function isMappedResponse(doc: Document, identifier: string): boolean {
  const declaration = getResponseDeclaration(doc, identifier);
  return declaration !== undefined && hasMapping(declaration);
}
