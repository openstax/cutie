import { deepEqual, deepEqualUnordered, sameFloat } from '../utils/equality.js';
import { canonicalValue, parseFloatLexical, parseResponseValue } from '../utils/typeParser.js';
import { compareMathExpressions, type MathComparisonMode } from './expressionEvaluator/math.js';

/**
 * Reads and applies the scoring data carried by qti-response-declaration elements:
 * correct responses, mappings and area mappings.
 *
 * Shared by response processing (which scores with them) and response evaluation
 * (which judges each interaction with them), so both compare responses identically.
 */

/**
 * Find the qti-response-declaration with the given identifier
 */
export function getResponseDeclaration(itemDoc: Document, identifier: string): Element | null {
  const declarations = itemDoc.getElementsByTagName('qti-response-declaration');
  for (let i = 0; i < declarations.length; i++) {
    if (declarations[i].getAttribute('identifier') === identifier) {
      return declarations[i];
    }
  }
  return null;
}

/**
 * Find the qti-outcome-declaration with the given identifier
 */
export function getOutcomeDeclaration(itemDoc: Document, identifier: string): Element | null {
  return Array.from(itemDoc.getElementsByTagName('qti-outcome-declaration'))
    .find((declaration) => declaration.getAttribute('identifier') === identifier) ?? null;
}

/**
 * Get the cardinality of a response declaration
 */
export function getResponseCardinality(itemDoc: Document, identifier: string): string {
  return getResponseDeclaration(itemDoc, identifier)?.getAttribute('cardinality') || 'single';
}

/**
 * Whether a response is a formula (data-response-type="formula"), compared
 * as math rather than as text
 */
export function isFormulaResponse(itemDoc: Document, identifier: string): boolean {
  return getResponseDeclaration(itemDoc, identifier)?.getAttribute('data-response-type') === 'formula';
}

/**
 * The comparison mode of a formula response: its data-comparison-mode when
 * that is strict, canonical or algebraic, otherwise canonical; null for a
 * response that isn't a formula
 */
export function getFormulaMode(itemDoc: Document, identifier: string): MathComparisonMode | null {
  if (!isFormulaResponse(itemDoc, identifier)) return null;
  const mode = getResponseDeclaration(itemDoc, identifier)?.getAttribute('data-comparison-mode');
  return mode === 'strict' || mode === 'canonical' || mode === 'algebraic' ? mode : 'canonical';
}

/**
 * Compare response values, using formula comparison when appropriate
 *
 * This is the single source of truth for response comparison. It detects
 * formula responses via data-response-type="formula" and routes to
 * Compute Engine comparison with the specified mode.
 */
export function compareResponseValues(
  itemDoc: Document,
  responseIdentifier: string,
  responseValue: unknown,
  correctValue: unknown
): boolean {
  const formulaMode = getFormulaMode(itemDoc, responseIdentifier);
  if (formulaMode) {
    return compareMathExpressions(
      String(responseValue ?? ''),
      String(correctValue ?? ''),
      formulaMode
    );
  }

  // Multiple cardinality responses are unordered sets; order should not matter
  const cardinality = getResponseCardinality(itemDoc, responseIdentifier);
  if (cardinality === 'multiple') {
    return deepEqualUnordered(responseValue, correctValue);
  }

  return deepEqual(responseValue, correctValue);
}

/**
 * Get the correct response value for a response variable, from its
 * qti-correct-response: the attempt's own when template processing set one
 * (see instantiateTemplate). Returns null when there is none.
 */
export function getCorrectResponse(itemDoc: Document, identifier: string): unknown {
  const declaration = getResponseDeclaration(itemDoc, identifier);
  const correctResponse = declaration?.getElementsByTagName('qti-correct-response')[0];
  if (!declaration || !correctResponse) return null;

  const cardinality = declaration.getAttribute('cardinality') || 'single';
  const baseType = declaration.getAttribute('base-type') || 'identifier';
  const valueElements = correctResponse.getElementsByTagName('qti-value');

  if (cardinality === 'single') {
    if (valueElements.length > 0) {
      return parseResponseValue(valueElements[0].textContent || '', baseType);
    }
  } else if (cardinality === 'multiple' || cardinality === 'ordered') {
    const values: unknown[] = [];
    for (let j = 0; j < valueElements.length; j++) {
      values.push(parseResponseValue(valueElements[j].textContent || '', baseType));
    }
    return values;
  }

  return null;
}

/**
 * Read an optional xs:double attribute: null when absent, NaN when it isn't in
 * XSD double lexical form (an authoring error, as for authored float values in
 * parseValue). A NaN bound clamps nothing.
 */
function readDoubleAttribute(element: Element, name: string): number | null {
  return element.hasAttribute(name) ? parseFloatLexical(element.getAttribute(name)!) ?? NaN : null;
}

/**
 * A map-key in the form findMapEntry compares: a number for a float or
 * duration (the raw text if it isn't one), else its canonical text
 */
function parseMapKey(text: string, baseType: string): string | number {
  const number = baseType === 'float' || baseType === 'duration' ? parseFloatLexical(text) : null;
  return number ?? canonicalValue(text, baseType);
}

/**
 * Get the response mapping from a response declaration
 */
export function getResponseMapping(itemDoc: Document, identifier: string): ResponseMapping | null {
  const declaration = getResponseDeclaration(itemDoc, identifier);
  const mappingElement = declaration?.getElementsByTagName('qti-mapping')[0];
  if (!declaration || !mappingElement) return null;

  const defaultValue = readDoubleAttribute(mappingElement, 'default-value') ?? 0;

  const baseType = declaration.getAttribute('base-type') || 'identifier';
  // case-sensitive applies to string matching only; identifiers (and the pairs
  // made of them) are always compared case-sensitively
  const isString = baseType === 'string';
  const mapEntries: MapEntry[] = [];
  const mapEntryElements = mappingElement.getElementsByTagName('qti-map-entry');

  for (let j = 0; j < mapEntryElements.length; j++) {
    const entry = mapEntryElements[j];
    const mapKey = entry.getAttribute('map-key');
    const mappedValue = entry.getAttribute('mapped-value');
    const caseSensitive = !isString || entry.getAttribute('case-sensitive') === 'true';
    if (mapKey && mappedValue) {
      mapEntries.push({
        mapKey: parseMapKey(mapKey, baseType),
        mappedValue: readDoubleAttribute(entry, 'mapped-value')!,
        caseSensitive
      });
    }
  }

  return {
    defaultValue,
    lowerBound: readDoubleAttribute(mappingElement, 'lower-bound'),
    upperBound: readDoubleAttribute(mappingElement, 'upper-bound'),
    entries: mapEntries
  };
}

/**
 * Get mapped value for a given response value.
 * String keys match case-insensitively by default; an entry can set
 * case-sensitive="true". Float and duration keys match by number. Keys of any
 * other base type match exactly (see getResponseMapping).
 */
export function getMappedValue(value: unknown, mapping: ResponseMapping): number {
  return findMapEntry(value, mapping)?.mappedValue ?? mapping.defaultValue;
}

/**
 * The map entry a response value hits, or null when it hits none (and the
 * mapping's default value applies). A float or duration key matches by number,
 * so 1.50 matches 1.5. A text value is parsed as a float for this, because
 * duration responses are stored as text. Other keys match as text,
 * case-insensitively unless the entry is case-sensitive, which
 * getResponseMapping sets for every non-string key.
 */
export function findMapEntry(value: unknown, mapping: ResponseMapping): MapEntry | null {
  const text = String(value);
  const number = typeof value === 'number' ? value : parseFloatLexical(text);

  for (const entry of mapping.entries) {
    if (mapKeyMatches(entry, text, number)) {
      return entry;
    }
  }

  return null;
}

/** Whether a value, given as text and as a number (null if it isn't one), matches an entry's key */
function mapKeyMatches({ mapKey, caseSensitive }: MapEntry, text: string, number: number | null): boolean {
  if (typeof mapKey === 'number') return number !== null && sameFloat(number, mapKey);
  return caseSensitive ? text === mapKey : text.toLowerCase() === mapKey.toLowerCase();
}

/**
 * Clamp a mapped total to the mapping's lower and upper bounds
 */
function applyMappingBounds(
  score: number,
  bounds: { lowerBound: number | null; upperBound: number | null }
): number {
  if (bounds.lowerBound !== null && score < bounds.lowerBound) {
    return bounds.lowerBound;
  }
  if (bounds.upperBound !== null && score > bounds.upperBound) {
    return bounds.upperBound;
  }
  return score;
}

/**
 * Map a response variable through its qti-mapping (the qti-map-response operator).
 * A container sums the mapped values of its distinct values: "If a container
 * contains multiple instances of the same value then that value is counted
 * once only" (QTI 3 Information Model, mapResponse). Values are compared as
 * stored, so this relies on identifier, pair and directedPair values having
 * been put in canonical form upstream (canonicalValue: parseResponseValue,
 * coerceResponseValue, getResponseMapping).
 * Returns 0 when the response is null or the declaration has no mapping.
 */
export function mapResponse(
  itemDoc: Document,
  identifier: string,
  variables: Record<string, unknown>
): number {
  const responseValue = variables[identifier];

  if (responseValue === null || responseValue === undefined) {
    return 0.0;
  }

  const mapping = getResponseMapping(itemDoc, identifier);
  if (!mapping) {
    return 0.0;
  }

  const score = Array.isArray(responseValue)
    ? [...new Set<unknown>(responseValue)].reduce<number>((sum, value) => sum + getMappedValue(value, mapping), 0)
    : getMappedValue(responseValue, mapping);

  return applyMappingBounds(score, mapping);
}

/**
 * The highest value a single response can map to: its best entry, or the
 * default value when that is higher, within the mapping's bounds
 */
export function getBestMappedValue(mapping: ResponseMapping): number {
  return getBestMapped(mapping.entries.map((entry) => entry.mappedValue), mapping);
}

/**
 * The highest total a choice response can map to when at most maxChoices of the
 * given choices can be selected (0 means no limit): the best positive values,
 * each choice mapped through the mapping (or its default), within the mapping's
 * bounds. NaN when any choice maps to NaN.
 */
export function getMaxChoiceMappedValue(
  mapping: ResponseMapping,
  choiceIdentifiers: string[],
  maxChoices: number
): number {
  // The identifiers stand in for response values, so they take the same form as
  // map keys even when the document's attributes are still padded
  const values = choiceIdentifiers.map((identifier) => getMappedValue(canonicalValue(identifier, 'identifier'), mapping));
  return sumBestValues(values, maxChoices, mapping);
}

/**
 * The sum of the best positive values, at most limit of them (0 means no
 * limit), clamped to the mapping's bounds. NaN when any of the values is.
 */
function sumBestValues(
  values: number[],
  limit: number,
  bounds: { lowerBound: number | null; upperBound: number | null }
): number {
  if (values.some(Number.isNaN)) return NaN;
  const positives = values.filter((value) => value > 0).sort((a, b) => b - a);
  const selected = limit > 0 ? positives.slice(0, limit) : positives;
  return applyMappingBounds(selected.reduce((sum, value) => sum + value, 0), bounds);
}

/**
 * Get area mapping from a response declaration
 */
export function getAreaMapping(itemDoc: Document, identifier: string): AreaMapping | null {
  const declaration = getResponseDeclaration(itemDoc, identifier);
  const areaMappingElement = declaration?.getElementsByTagName('qti-area-mapping')[0];
  if (!areaMappingElement) return null;

  const defaultValue = readDoubleAttribute(areaMappingElement, 'default-value') ?? 0;

  const areaMapEntries: AreaMapEntry[] = [];
  const entryElements = areaMappingElement.getElementsByTagName('qti-area-map-entry');

  for (let j = 0; j < entryElements.length; j++) {
    const entry = entryElements[j];
    const shape = entry.getAttribute('shape');
    const coords = entry.getAttribute('coords');
    const mappedValue = entry.getAttribute('mapped-value');

    if (shape && coords && mappedValue) {
      areaMapEntries.push({
        shape,
        coords: coords.split(',').map(c => parseFloat(c.trim())),
        mappedValue: readDoubleAttribute(entry, 'mapped-value')!
      });
    }
  }

  return {
    defaultValue,
    lowerBound: readDoubleAttribute(areaMappingElement, 'lower-bound'),
    upperBound: readDoubleAttribute(areaMappingElement, 'upper-bound'),
    entries: areaMapEntries
  };
}

/**
 * Find the area a point falls in: the first entry containing it, so areas
 * listed first take priority where they overlap. Returns -1 when the point
 * is in no area or cannot be parsed.
 */
function findAreaIndex(point: unknown, areaMapping: AreaMapping): number {
  // Parse point - can be string like "100 100" or array [100, 100]
  let x: number, y: number;

  if (typeof point === 'string') {
    const parts = point.trim().split(/\s+/);
    x = parseFloat(parts[0]);
    y = parseFloat(parts[1]);
  } else if (Array.isArray(point) && point.length >= 2) {
    x = Number(point[0]);
    y = Number(point[1]);
  } else {
    return -1;
  }

  return areaMapping.entries.findIndex((entry) => isPointInArea(x, y, entry.shape, entry.coords));
}

/**
 * Map a point response variable through its qti-area-mapping (the
 * qti-map-response-point operator). Returns 0 when the response is null or the
 * declaration has no area mapping.
 *
 * Per QTI, when mapping containers each area is mapped once only: several
 * points in the same area add its value to the total just once. A point in no
 * area adds the default value. The total is clamped to the mapping's bounds.
 */
export function mapResponsePoint(
  itemDoc: Document,
  identifier: string,
  variables: Record<string, unknown>
): number {
  const responseValue = variables[identifier];

  if (responseValue === null || responseValue === undefined) {
    return 0;
  }

  const areaMapping = getAreaMapping(itemDoc, identifier);
  if (!areaMapping) {
    return 0;
  }

  const points = Array.isArray(responseValue) ? responseValue : [responseValue];
  const mappedAreas = new Set<number>();
  let score = 0;

  for (const point of points) {
    const areaIndex = findAreaIndex(point, areaMapping);
    if (areaIndex === -1) {
      score += areaMapping.defaultValue;
    } else if (!mappedAreas.has(areaIndex)) {
      mappedAreas.add(areaIndex);
      score += areaMapping.entries[areaIndex].mappedValue;
    }
  }

  return applyMappingBounds(score, areaMapping);
}

/**
 * The highest value a single point response can map to: its best area, or
 * the default value when that is higher, within the mapping's bounds
 */
export function getBestAreaMappedValue(areaMapping: AreaMapping): number {
  return getBestMapped(areaMapping.entries.map((entry) => entry.mappedValue), areaMapping);
}

/**
 * The highest total a multiple point response can map to when at most maxPoints
 * points can be selected (0 means no limit). Each area counts once and a point
 * in no area earns the default, so with a positive default and no limit the
 * maximum is only known from the upper bound (null without one). NaN when an
 * area's value or the default is NaN.
 */
export function getMaxSelectedAreasMappedValue(areaMapping: AreaMapping, maxPoints: number): number | null {
  const values = areaMapping.entries.map((entry) => entry.mappedValue);
  if ([areaMapping.defaultValue, ...values].some(Number.isNaN)) return NaN;

  if (maxPoints === 0) {
    // Every point outside the areas earns the default, so only the upper bound limits a positive one
    if (areaMapping.defaultValue > 0) return areaMapping.upperBound;
    return sumBestValues(values, 0, areaMapping);
  }

  // Each point goes to the best area left, or outside every area for the default
  const best = values.filter((value) => value > 0 && value > areaMapping.defaultValue)
    .sort((a, b) => b - a)
    .slice(0, maxPoints);
  const outside = areaMapping.defaultValue > 0 ? (maxPoints - best.length) * areaMapping.defaultValue : 0;
  return applyMappingBounds(best.reduce((sum, value) => sum + value, outside), areaMapping);
}

/**
 * Whether a response's mapping (qti-mapping or qti-area-mapping) can award a
 * negative value: a negative entry or default that no lower-bound of 0 or more
 * stops, or a negative upper-bound. A response without a mapping can't.
 *
 * The spec defines the bounds for mapping a container, so for a single
 * response a lower-bound isn't relied on: any negative entry or default counts.
 *
 * Identifier attributes are read as written; pass a document from
 * `parseQtiDocument` (as core's entry points do).
 */
export function canMappingBeNegative(itemDoc: Document, identifier: string): boolean {
  const mapping = getResponseMapping(itemDoc, identifier) ?? getAreaMapping(itemDoc, identifier);
  if (!mapping) return false;
  const hasNegative = mapping.defaultValue < 0 || mapping.entries.some((entry) => entry.mappedValue < 0);
  if (mapping.upperBound !== null && mapping.upperBound < 0) return true;
  if (getResponseCardinality(itemDoc, identifier) === 'single') return hasNegative;
  if (mapping.lowerBound !== null && mapping.lowerBound >= 0) return false;
  return hasNegative;
}

/**
 * The highest value one of a set of mapped values, or the default for a value
 * mapped by none, can reach, within the mapping's bounds
 */
function getBestMapped(
  values: number[],
  mapping: { defaultValue: number; lowerBound: number | null; upperBound: number | null }
): number {
  return applyMappingBounds(Math.max(mapping.defaultValue, ...values), mapping);
}

/**
 * Check if a point is inside a defined area
 */
function isPointInArea(x: number, y: number, shape: string, coords: number[]): boolean {
  switch (shape) {
    case 'circle':
      // coords: [centerX, centerY, radius]
      if (coords.length >= 3) {
        const [cx, cy, r] = coords;
        const distance = Math.sqrt(Math.pow(x - cx, 2) + Math.pow(y - cy, 2));
        return distance <= r;
      }
      return false;

    case 'rect':
      // coords: [x1, y1, x2, y2]
      if (coords.length >= 4) {
        const [x1, y1, x2, y2] = coords;
        return x >= x1 && x <= x2 && y >= y1 && y <= y2;
      }
      return false;

    case 'poly': {
      // coords: [x1, y1, x2, y2, x3, y3, ...]
      // Use ray casting algorithm
      if (coords.length < 6) return false;

      let inside = false;
      for (let i = 0, j = coords.length - 2; i < coords.length; i += 2) {
        const xi = coords[i], yi = coords[i + 1];
        const xj = coords[j], yj = coords[j + 1];

        const intersect = ((yi > y) !== (yj > y))
          && (x < (xj - xi) * (y - yi) / (yj - yi) + xi);
        if (intersect) inside = !inside;

        j = i;
      }
      return inside;
    }

    default:
      return false;
  }
}

// Type definitions

export interface MapEntry {
  /** A number for a float or duration key, else text */
  mapKey: string | number;
  mappedValue: number;
  /** Whether the key must match exactly: always for non-string base types, else the entry's case-sensitive (default false) */
  caseSensitive: boolean;
}

export interface ResponseMapping {
  defaultValue: number;
  lowerBound: number | null;
  upperBound: number | null;
  entries: MapEntry[];
}

export interface AreaMapping {
  defaultValue: number;
  lowerBound: number | null;
  upperBound: number | null;
  entries: AreaMapEntry[];
}

interface AreaMapEntry {
  shape: string;
  coords: number[];
  mappedValue: number;
}
