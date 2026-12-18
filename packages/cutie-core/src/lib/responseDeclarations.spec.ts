import { DOMParser } from '@xmldom/xmldom';
import { describe, expect, test } from 'vitest';
import { inferResponseMaxScore } from './deriveMaxScore.js';
import {
  canMappingBeNegative,
  compareResponseValues,
  getAreaMapping,
  getCorrectResponse,
  getFormulaMode,
  getResponseMapping,
  mapResponse,
  mapResponsePoint,
} from './responseDeclarations.js';
import { getResponseFullCredit } from './responseFullCredit.js';

const parseXML = (xml: string): Document => new DOMParser().parseFromString(xml, 'text/xml');

describe('canMappingBeNegative', () => {
  const mappedItem = (cardinality: string, mappingAttributes: string, mappedValue: string) => parseXML(`
    <qti-assessment-item>
      <qti-response-declaration identifier="RESPONSE" cardinality="${cardinality}" base-type="identifier">
        <qti-mapping ${mappingAttributes}><qti-map-entry map-key="A" mapped-value="${mappedValue}"/></qti-mapping>
      </qti-response-declaration>
      <qti-response-declaration identifier="UNMAPPED" cardinality="single" base-type="identifier"/>
    </qti-assessment-item>
  `);

  test.each([
    ['a negative entry', '', '-1', true],
    ['a negative default', 'default-value="-1"', '1', true],
    ['a negative upper-bound', 'upper-bound="-1"', '1', true],
    ['negatives with a lower-bound of 0', 'default-value="-1" lower-bound="0"', '-1', false],
    ['no negatives', '', '1', false],
  ])('multiple cardinality with %s', (_name, mappingAttributes, mappedValue, expected) => {
    expect(canMappingBeNegative(mappedItem('multiple', mappingAttributes, mappedValue), 'RESPONSE')).toBe(expected);
  });

  test('single cardinality with negatives, whatever its lower-bound', () => {
    expect(canMappingBeNegative(mappedItem('single', 'lower-bound="0"', '-1'), 'RESPONSE')).toBe(true);
  });

  test('single cardinality with a negative upper-bound', () => {
    expect(canMappingBeNegative(mappedItem('single', 'upper-bound="-1"', '1'), 'RESPONSE')).toBe(true);
  });

  test('a response without a mapping', () => {
    expect(canMappingBeNegative(mappedItem('single', '', '1'), 'UNMAPPED')).toBe(false);
  });
});

// The attributes of a mapping and its entries are XSD doubles (QTI 3
// Information Model Tables 5.88, 7.21, 5.5 and 7.4)
describe.each([
  {
    name: 'qti-mapping',
    read: getResponseMapping,
    score: mapResponse,
    declaration: (attributes: string, mappedValue: string) => `
      <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
        <qti-mapping ${attributes}><qti-map-entry map-key="A" mapped-value="${mappedValue}"/></qti-mapping>
      </qti-response-declaration>`,
    response: 'A',
  },
  {
    name: 'qti-area-mapping',
    read: getAreaMapping,
    score: mapResponsePoint,
    declaration: (attributes: string, mappedValue: string) => `
      <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="point">
        <qti-area-mapping ${attributes}>
          <qti-area-map-entry shape="rect" coords="0,0,10,10" mapped-value="${mappedValue}"/>
        </qti-area-mapping>
      </qti-response-declaration>`,
    response: '5 5',
  },
])('$name: numeric attributes', ({ read, score, declaration, response }) => {
  const itemDoc = (attributes: string, mappedValue: string) =>
    parseXML(`<qti-assessment-item>${declaration(attributes, mappedValue)}</qti-assessment-item>`);
  const readMapping = (attributes: string, mappedValue = '1') => read(itemDoc(attributes, mappedValue), 'RESPONSE');
  const scoreFor = (attributes: string, mappedValue: string) =>
    score(itemDoc(attributes, mappedValue), 'RESPONSE', { RESPONSE: response });

  test('can be padded or have an exponent', () => {
    const mapping = readMapping('upper-bound="1e1"', ' 1.5 ');
    expect(mapping?.entries[0].mappedValue).toBe(1.5);
    expect(mapping?.upperBound).toBe(10);
  });

  test('can be INF or -INF', () => {
    const mapping = readMapping('default-value="INF" lower-bound="-INF" upper-bound="INF"', '-INF');
    expect(mapping?.defaultValue).toBe(Infinity);
    expect(mapping?.lowerBound).toBe(-Infinity);
    expect(mapping?.upperBound).toBe(Infinity);
    expect(mapping?.entries[0].mappedValue).toBe(-Infinity);
  });

  test('an infinite bound does not clamp', () => {
    expect(scoreFor('lower-bound="-INF" upper-bound="INF"', '-5')).toBe(-5);
  });

  test('an infinite mapped value is clamped to the bound', () => {
    expect(scoreFor('upper-bound="5"', 'INF')).toBe(5);
  });

  test('are NaN when they are not XSD doubles', () => {
    const mapping = readMapping('default-value="0.5x" lower-bound="0x1" upper-bound="0.5abc"', '1.5abc');
    expect(mapping?.defaultValue).toBeNaN();
    expect(mapping?.lowerBound).toBeNaN();
    expect(mapping?.upperBound).toBeNaN();
    expect(mapping?.entries[0].mappedValue).toBeNaN();
  });

  test('a bound that is not an XSD double does not clamp', () => {
    expect(scoreFor('upper-bound="0.5abc"', '1')).toBe(1);
  });

  test('when missing, the default is 0 and there are no bounds', () => {
    const mapping = readMapping('');
    expect(mapping?.defaultValue).toBe(0);
    expect(mapping?.lowerBound).toBeNull();
    expect(mapping?.upperBound).toBeNull();
  });

  test('an empty default is NaN, not 0', () => {
    expect(readMapping('default-value=""')?.defaultValue).toBeNaN();
  });
});

describe('mapResponse: map key case', () => {
  const scoreFor = (baseType: string, cardinality: string, entries: string, response: unknown) =>
    mapResponse(parseXML(`
      <qti-assessment-item>
        <qti-response-declaration identifier="RESPONSE" cardinality="${cardinality}" base-type="${baseType}">
          <qti-mapping default-value="0">${entries}</qti-mapping>
        </qti-response-declaration>
      </qti-assessment-item>`), 'RESPONSE', { RESPONSE: response });

  test('identifier keys match exactly', () => {
    const entries = '<qti-map-entry map-key="A" mapped-value="1"/>';
    expect(scoreFor('identifier', 'single', entries, 'A')).toBe(1);
    expect(scoreFor('identifier', 'single', entries, 'a')).toBe(0);
  });

  test('identifier keys match exactly even when the entry says case-sensitive="false"', () => {
    const entries = '<qti-map-entry map-key="A" mapped-value="1" case-sensitive="false"/>';
    expect(scoreFor('identifier', 'single', entries, 'a')).toBe(0);
  });

  test('a case variant of a mapped identifier earns nothing extra', () => {
    const entries = '<qti-map-entry map-key="A" mapped-value="1"/>';
    expect(scoreFor('identifier', 'multiple', entries, ['A', 'a'])).toBe(1);
  });

  test('pair keys match exactly', () => {
    const entries = '<qti-map-entry map-key="S0 T0" mapped-value="1"/>';
    expect(scoreFor('pair', 'multiple', entries, ['S0 T0', 's0 t0'])).toBe(1);
    expect(scoreFor('pair', 'single', entries, 's0 t0')).toBe(0);
  });

  test('directedPair keys match exactly', () => {
    const entries = '<qti-map-entry map-key="S0 T0" mapped-value="1"/>';
    expect(scoreFor('directedPair', 'single', entries, 's0 t0')).toBe(0);
    expect(scoreFor('directedPair', 'single', entries, 'S0 T0')).toBe(1);
  });

  test('directedPair keys are normalized, so a key with a run of spaces matches', () => {
    const entries = '<qti-map-entry map-key="S0  T0" mapped-value="1"/>';
    expect(scoreFor('directedPair', 'single', entries, 'S0 T0')).toBe(1);
  });

  test('string keys match case-insensitively by default', () => {
    expect(scoreFor('string', 'single', '<qti-map-entry map-key="york" mapped-value="1"/>', 'YORK')).toBe(1);
  });

  test('string keys match exactly when the entry is case-sensitive', () => {
    const entries = '<qti-map-entry map-key="York" mapped-value="1" case-sensitive="true"/>';
    expect(scoreFor('string', 'single', entries, 'york')).toBe(0);
    expect(scoreFor('string', 'single', entries, 'York')).toBe(1);
  });
});

describe('getFormulaMode', () => {
  test('returns mode from formula response declaration', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item>
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string"
    data-response-type="formula" data-comparison-mode="algebraic">
  </qti-response-declaration>
</qti-assessment-item>`;

    const itemDoc = parseXML(xml);
    expect(getFormulaMode(itemDoc, 'RESPONSE')).toBe('algebraic');
  });

  test('returns canonical as default for formula without mode', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item>
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string"
    data-response-type="formula">
  </qti-response-declaration>
</qti-assessment-item>`;

    const itemDoc = parseXML(xml);
    expect(getFormulaMode(itemDoc, 'RESPONSE')).toBe('canonical');
  });

  test('returns null for non-formula response', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item>
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string">
  </qti-response-declaration>
</qti-assessment-item>`;

    const itemDoc = parseXML(xml);
    expect(getFormulaMode(itemDoc, 'RESPONSE')).toBe(null);
  });

  test('returns null for non-existent response', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item>
  <qti-response-declaration identifier="OTHER" cardinality="single" base-type="string"
    data-response-type="formula">
  </qti-response-declaration>
</qti-assessment-item>`;

    const itemDoc = parseXML(xml);
    expect(getFormulaMode(itemDoc, 'RESPONSE')).toBe(null);
  });

  test('handles all valid modes', () => {
    const modes = ['strict', 'canonical', 'algebraic'] as const;

    for (const mode of modes) {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item>
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string"
    data-response-type="formula" data-comparison-mode="${mode}">
  </qti-response-declaration>
</qti-assessment-item>`;

      const itemDoc = parseXML(xml);
      expect(getFormulaMode(itemDoc, 'RESPONSE')).toBe(mode);
    }
  });
});

describe('compareResponseValues: formula responses', () => {
  test('an unrecognized data-comparison-mode compares as canonical', () => {
    const itemDoc = parseXML(`
      <qti-assessment-item>
        <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string"
          data-response-type="formula" data-comparison-mode="bogus"/>
      </qti-assessment-item>`);
    expect(compareResponseValues(itemDoc, 'RESPONSE', 'x+1', '1+x')).toBe(true);
  });

  describe('with several values', () => {
    const compare = (cardinality: string, response: unknown, correct: unknown) =>
      compareResponseValues(parseXML(`
        <qti-assessment-item>
          <qti-response-declaration identifier="RESPONSE" cardinality="${cardinality}" base-type="string"
            data-response-type="formula"/>
        </qti-assessment-item>`), 'RESPONSE', response, correct);

    test('a multiple response matches member by member in any order, counting repeats', () => {
      expect(compare('multiple', ['y', 'x+1'], ['1+x', 'y'])).toBe(true);
      expect(compare('multiple', ['x', 'x'], ['x', 'y'])).toBe(false);
    });

    test('an ordered response matches member by member in order', () => {
      expect(compare('ordered', ['x+1', 'y'], ['1+x', 'y'])).toBe(true);
      expect(compare('ordered', ['y', 'x+1'], ['1+x', 'y'])).toBe(false);
    });

    test.each(['multiple', 'ordered'])('a comma inside a member of a %s response is not a member boundary', (cardinality) => {
      expect(compare(cardinality, ['1,2'], ['1', '2'])).toBe(false);
      expect(compare(cardinality, ['1,2', '3'], ['1', '2,3'])).toBe(false);
    });

    test('a container does not match a single value', () => {
      expect(compare('multiple', ['x'], 'x')).toBe(false);
    });
  });
});

// Attempts refuse such an item, but the editor asks about ones it has only loaded
test('a declaration without a base type has no correct response or mapping to read', () => {
  const doc = new DOMParser().parseFromString(`<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0">
    <qti-response-declaration identifier="RESPONSE" cardinality="multiple">
      <qti-correct-response><qti-value>A</qti-value></qti-correct-response>
      <qti-mapping default-value="0"><qti-map-entry map-key="A" mapped-value="1"/></qti-mapping>
    </qti-response-declaration>
  </qti-assessment-item>`, 'text/xml');
  expect(getCorrectResponse(doc, 'RESPONSE')).toBeNull();
  expect(getResponseMapping(doc, 'RESPONSE')).toBeNull();
  expect(getResponseFullCredit(doc, 'RESPONSE')).toBeNull();
  expect(inferResponseMaxScore(doc, 'RESPONSE')).toBeNull();
});
