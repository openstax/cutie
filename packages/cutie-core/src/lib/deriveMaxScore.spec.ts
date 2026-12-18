/* spell-checker: ignore hottext */
import { DOMParser } from '@xmldom/xmldom';
import { describe, expect, test } from 'vitest';
import { deriveMaxScore, inferResponseMaxScore } from './deriveMaxScore.js';

// Helper to create Document from XML string
const parseXML = (xml: string): Document => {
  return new DOMParser().parseFromString(xml, 'text/xml');
};

describe('deriveMaxScore', () => {
  describe('Explicit MAXSCORE variable (highest priority)', () => {
    test('should return explicit MAXSCORE when present', () => {
      const itemDoc = parseXML(`
        <qti-assessment-item>
          <qti-response-processing>
            <qti-set-outcome-value identifier="SCORE">
              <qti-base-value base-type="float">1.0</qti-base-value>
            </qti-set-outcome-value>
          </qti-response-processing>
        </qti-assessment-item>
      `);

      const variables: Record<string, unknown> = {
        SCORE: 0,
        MAXSCORE: 5.0
      };

      const result = deriveMaxScore(itemDoc, variables);
      expect(result).toBe(5.0);
    });
  });

  describe('Normal-maximum attribute on SCORE outcome', () => {
    test('should return normal-maximum when present on SCORE outcome declaration', () => {
      const itemDoc = parseXML(`
        <qti-assessment-item>
          <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float"
                                   normal-maximum="5.0"/>
        </qti-assessment-item>
      `);

      const variables: Record<string, unknown> = {};

      const result = deriveMaxScore(itemDoc, variables);
      expect(result).toBe(5.0);
    });

    test('should ignore normal-maximum on non-SCORE outcome declarations', () => {
      const itemDoc = parseXML(`
        <qti-assessment-item>
          <qti-outcome-declaration identifier="OTHER" cardinality="single" base-type="float"
                                   normal-maximum="10.0"/>
        </qti-assessment-item>
      `);

      const variables: Record<string, unknown> = {};

      const result = deriveMaxScore(itemDoc, variables);
      expect(result).toBeNull();
    });

    test('should prefer explicit MAXSCORE variable over normal-maximum', () => {
      const itemDoc = parseXML(`
        <qti-assessment-item>
          <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float"
                                   normal-maximum="5.0"/>
        </qti-assessment-item>
      `);

      const variables: Record<string, unknown> = { MAXSCORE: 10 };

      const result = deriveMaxScore(itemDoc, variables);
      expect(result).toBe(10);
    });
  });

  describe('Declared maximums that are not usable', () => {
    const scoreItem = (normalMaximum: string) => new DOMParser().parseFromString(`
      <qti-assessment-item>
        <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float" normal-maximum="${normalMaximum}"/>
      </qti-assessment-item>
    `, 'text/xml');

    test('throws for a MAXSCORE that is not a finite number', () => {
      expect(() => deriveMaxScore(scoreItem('3'), { MAXSCORE: NaN })).toThrow('MAXSCORE must be a finite number, got NaN');
      expect(() => deriveMaxScore(scoreItem('3'), { MAXSCORE: Infinity })).toThrow('MAXSCORE must be a finite number, got INF');
    });

    test('falls through a MAXSCORE that is NULL', () => {
      expect(deriveMaxScore(scoreItem('3'), { MAXSCORE: null })).toBe(3);
      expect(deriveMaxScore(scoreItem('3'), {})).toBe(3);
    });

    test.each(['INF', 'NaN', '-1', '0', '1 pt', ''])('throws for a normal-maximum of "%s"', (normalMaximum) => {
      expect(() => deriveMaxScore(scoreItem(normalMaximum), {})).toThrow(`normal-maximum must be a positive number, got "${normalMaximum}"`);
    });
  });

  describe('An item that declares no maximum', () => {
    const mapped = '<qti-mapping upper-bound="3"><qti-map-entry map-key="A" mapped-value="2"/><qti-map-entry map-key="B" mapped-value="5"/></qti-mapping>';
    const itemWith = (processing: string, declaration = `<qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">${mapped}</qti-response-declaration>`) => parseXML(`
      <qti-assessment-item>
        ${declaration}
        <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float"/>
        ${processing}
      </qti-assessment-item>
    `);
    const template = (name: string) => `<qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/${name}.xml"/>`;
    const setScore = (expression: string) => `<qti-set-outcome-value identifier="SCORE">${expression}</qti-set-outcome-value>`;

    test.each([
      ['match_correct', 1],
      ['CC2_match_basic', 1],
      ['map_response', 3],
      ['CC2_map_response', 3],
    ])('has the most the %s template can score', (name, expected) => {
      expect(deriveMaxScore(itemWith(template(name)), { SCORE: 0 })).toBe(expected);
    });

    test('has the most the map_response_point template can score, from the area mapping', () => {
      const declaration = `<qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="point">
        <qti-area-mapping><qti-area-map-entry shape="circle" coords="100,100,10" mapped-value="4"/></qti-area-mapping>
      </qti-response-declaration>`;
      expect(deriveMaxScore(itemWith(template('map_response_point'), declaration), {})).toBe(4);
    });

    test('has none from map_response when the most the mapping can award isn\'t known', () => {
      const pairs = '<qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="directedPair"><qti-mapping><qti-map-entry map-key="A X" mapped-value="1"/></qti-mapping></qti-response-declaration>';
      expect(deriveMaxScore(itemWith(template('map_response'), pairs), {})).toBeNull();
    });

    test('reads only the kind of mapping the template uses, and only RESPONSE\'s', () => {
      const area = '<qti-area-mapping><qti-area-map-entry shape="circle" coords="1,1,1" mapped-value="5"/></qti-area-mapping>';
      const both = `<qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="point">${area}</qti-response-declaration>`;
      expect(deriveMaxScore(itemWith(template('map_response'), both), {})).toBeNull();
      expect(deriveMaxScore(itemWith(template('map_response_point'), both), {})).toBe(5);

      const other = (responseMapping: string) => `
        <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">${responseMapping}</qti-response-declaration>
        <qti-response-declaration identifier="OTHER" cardinality="single" base-type="identifier"><qti-mapping><qti-map-entry map-key="A" mapped-value="9"/></qti-mapping></qti-response-declaration>`;
      expect(deriveMaxScore(itemWith(template('map_response'), other(mapped)), {})).toBe(3);
      expect(deriveMaxScore(itemWith(template('map_response'), other('')), {})).toBeNull();
    });

    test('prefers a declared maximum to the template', () => {
      expect(deriveMaxScore(itemWith(template('match_correct')), { MAXSCORE: 5 })).toBe(5);
    });

    test.each([
      ['a mapped response', setScore('<qti-map-response identifier="RESPONSE"/>')],
      ['a sum', setScore('<qti-sum><qti-map-response identifier="RESPONSE"/><qti-base-value base-type="float">1</qti-base-value></qti-sum>')],
      ['the rules of match_correct, written inline', `<qti-response-condition>
        <qti-response-if><qti-match><qti-variable identifier="RESPONSE"/><qti-correct identifier="RESPONSE"/></qti-match>${setScore('<qti-base-value base-type="float">1</qti-base-value>')}</qti-response-if>
        <qti-response-else>${setScore('<qti-base-value base-type="float">0</qti-base-value>')}</qti-response-else>
      </qti-response-condition>`],
    ])('has none from inline rules: %s', (_, rules) => {
      expect(deriveMaxScore(itemWith(`<qti-response-processing>${rules}</qti-response-processing>`), { SCORE: 0 })).toBeNull();
    });

    test('has none without response processing', () => {
      expect(deriveMaxScore(itemWith(''), { SCORE: 0 })).toBeNull();
    });
  });
});

describe('inferResponseMaxScore', () => {
  describe('Mapping bounds', () => {
    test('caps the mapped maximum at upper-bound', () => {
      const itemDoc = parseXML(`
        <qti-assessment-item>
          <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier">
            <qti-mapping upper-bound="2">
              <qti-map-entry map-key="A" mapped-value="2"/>
              <qti-map-entry map-key="B" mapped-value="1"/>
            </qti-mapping>
          </qti-response-declaration>
          <qti-item-body>
            <qti-choice-interaction response-identifier="RESPONSE" max-choices="0">
              <qti-simple-choice identifier="A">A</qti-simple-choice>
              <qti-simple-choice identifier="B">B</qti-simple-choice>
            </qti-choice-interaction>
          </qti-item-body>
        </qti-assessment-item>
      `);

      expect(inferResponseMaxScore(itemDoc, 'RESPONSE')).toBe(2);
    });

    test('ignores an upper-bound the mapping cannot reach', () => {
      const itemDoc = parseXML(`
        <qti-assessment-item>
          <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
            <qti-mapping upper-bound="3">
              <qti-map-entry map-key="A" mapped-value="2"/>
              <qti-map-entry map-key="B" mapped-value="1"/>
            </qti-mapping>
          </qti-response-declaration>
        </qti-assessment-item>
      `);

      expect(inferResponseMaxScore(itemDoc, 'RESPONSE')).toBe(2);
    });

    test.each([
      ['an INF mapped value is capped at upper-bound', 'upper-bound="4"', 'INF', 4],
      ['an INF mapped value gives no maximum', '', 'INF', null],
      ['a mapped value that is not a number gives no maximum', '', '2abc', null],
    ])('%s', (_label, attributes, mappedValue, expected) => {
      const itemDoc = parseXML(`
        <qti-assessment-item>
          <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
            <qti-mapping ${attributes}><qti-map-entry map-key="A" mapped-value="${mappedValue}"/></qti-mapping>
          </qti-response-declaration>
          <qti-response-processing>
            <qti-set-outcome-value identifier="SCORE"><qti-map-response identifier="RESPONSE"/></qti-set-outcome-value>
          </qti-response-processing>
        </qti-assessment-item>
      `);

      expect(inferResponseMaxScore(itemDoc, 'RESPONSE')).toBe(expected);
    });
  });

  describe('Mapped values that are not numbers, for multiple cardinality', () => {
    const choiceItem = (defaultValue: string, b: string, extraChoice = '') => parseXML(`
      <qti-assessment-item>
        <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier">
          <qti-mapping default-value="${defaultValue}">
            <qti-map-entry map-key="A" mapped-value="1"/>
            <qti-map-entry map-key="B" mapped-value="${b}"/>
          </qti-mapping>
        </qti-response-declaration>
        <qti-item-body>
          <qti-choice-interaction response-identifier="RESPONSE" max-choices="2">
            <qti-simple-choice identifier="A">A</qti-simple-choice>
            <qti-simple-choice identifier="B">B</qti-simple-choice>
            ${extraChoice}
          </qti-choice-interaction>
        </qti-item-body>
        <qti-response-processing>
          <qti-set-outcome-value identifier="SCORE"><qti-map-response identifier="RESPONSE"/></qti-set-outcome-value>
        </qti-response-processing>
      </qti-assessment-item>
    `);

    test('a choice item with a malformed entry gives no maximum', () => {
      expect(inferResponseMaxScore(choiceItem('0', '1abc'), 'RESPONSE')).toBeNull();
    });

    test('a choice item with an unlisted choice and a malformed default gives no maximum', () => {
      const unlisted = '<qti-simple-choice identifier="C">C</qti-simple-choice>';
      expect(inferResponseMaxScore(choiceItem('', '1', unlisted), 'RESPONSE')).toBeNull();
    });

    test('a malformed default is ignored when every choice has an entry', () => {
      expect(inferResponseMaxScore(choiceItem('', '1'), 'RESPONSE')).toBe(2);
    });

    test.each([
      ['a malformed default', 'default-value=""', '2', '2'],
      ['a malformed default and no point limit', 'default-value=""', '2', '0'],
      ['a malformed area value', 'default-value="0"', '2abc', '2'],
      ['a malformed area value and no point limit', 'default-value="1" upper-bound="4"', '2abc', '0'],
    ])('an area mapping with %s gives no maximum', (_label, attributes, mappedValue, maxChoices) => {
      const itemDoc = parseXML(`
        <qti-assessment-item>
          <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="point">
            <qti-area-mapping ${attributes}>
              <qti-area-map-entry shape="circle" coords="100,100,10" mapped-value="1"/>
              <qti-area-map-entry shape="circle" coords="200,200,10" mapped-value="${mappedValue}"/>
            </qti-area-mapping>
          </qti-response-declaration>
          <qti-item-body>
            <qti-select-point-interaction response-identifier="RESPONSE" max-choices="${maxChoices}"/>
          </qti-item-body>
          <qti-response-processing>
            <qti-set-outcome-value identifier="SCORE"><qti-map-response identifier="RESPONSE"/></qti-set-outcome-value>
          </qti-response-processing>
        </qti-assessment-item>
      `);

      expect(inferResponseMaxScore(itemDoc, 'RESPONSE')).toBeNull();
    });
  });

  describe('Mapping key case', () => {
    test('does not credit a choice that differs from a mapped identifier only by case', () => {
      const itemDoc = parseXML(`
        <qti-assessment-item>
          <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier">
            <qti-mapping>
              <qti-map-entry map-key="A" mapped-value="1"/>
            </qti-mapping>
          </qti-response-declaration>
          <qti-item-body>
            <qti-choice-interaction response-identifier="RESPONSE" max-choices="0">
              <qti-simple-choice identifier="A">A</qti-simple-choice>
              <qti-simple-choice identifier="a">a</qti-simple-choice>
            </qti-choice-interaction>
          </qti-item-body>
        </qti-assessment-item>
      `);

      expect(inferResponseMaxScore(itemDoc, 'RESPONSE')).toBe(1);
    });
  });

  describe('Mapping with negative entries', () => {
    test('sums only positive entries for multiple cardinality without lower-bound', () => {
      // Choosing A and B, and not C, scores 2
      const itemDoc = parseXML(`
        <qti-assessment-item>
          <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier">
            <qti-mapping>
              <qti-map-entry map-key="A" mapped-value="1"/>
              <qti-map-entry map-key="B" mapped-value="1"/>
              <qti-map-entry map-key="C" mapped-value="-1"/>
            </qti-mapping>
          </qti-response-declaration>
          <qti-item-body>
            <qti-choice-interaction response-identifier="RESPONSE" max-choices="0">
              <qti-simple-choice identifier="A">A</qti-simple-choice>
              <qti-simple-choice identifier="B">B</qti-simple-choice>
              <qti-simple-choice identifier="C">C</qti-simple-choice>
            </qti-choice-interaction>
          </qti-item-body>
        </qti-assessment-item>
      `);

      expect(inferResponseMaxScore(itemDoc, 'RESPONSE')).toBe(2);
    });

    test('counts a positive default-value for single cardinality', () => {
      const itemDoc = parseXML(`
        <qti-assessment-item>
          <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
            <qti-mapping default-value="2">
              <qti-map-entry map-key="A" mapped-value="1"/>
            </qti-mapping>
          </qti-response-declaration>
        </qti-assessment-item>
      `);

      expect(inferResponseMaxScore(itemDoc, 'RESPONSE')).toBe(2);
    });
  });

  describe('Area mapping', () => {
    test('returns the best area for single cardinality', () => {
      const itemDoc = parseXML(`
        <qti-assessment-item>
          <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="point">
            <qti-area-mapping>
              <qti-area-map-entry shape="circle" coords="100,100,10" mapped-value="5"/>
              <qti-area-map-entry shape="circle" coords="200,200,10" mapped-value="2"/>
            </qti-area-mapping>
          </qti-response-declaration>
          <qti-response-processing template="map_response_point"/>
        </qti-assessment-item>
      `);

      expect(inferResponseMaxScore(itemDoc, 'RESPONSE')).toBe(5);
    });

    test('sums the positive areas for multiple cardinality', () => {
      const itemDoc = parseXML(`
        <qti-assessment-item>
          <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="point">
            <qti-area-mapping>
              <qti-area-map-entry shape="circle" coords="100,100,10" mapped-value="2"/>
              <qti-area-map-entry shape="circle" coords="200,200,10" mapped-value="3"/>
              <qti-area-map-entry shape="circle" coords="300,300,10" mapped-value="-1"/>
            </qti-area-mapping>
          </qti-response-declaration>
          <qti-item-body>
            <qti-select-point-interaction response-identifier="RESPONSE" max-choices="0"/>
          </qti-item-body>
          <qti-response-processing template="map_response_point"/>
        </qti-assessment-item>
      `);

      expect(inferResponseMaxScore(itemDoc, 'RESPONSE')).toBe(5);
    });

    test('caps the maximum at upper-bound', () => {
      const itemDoc = parseXML(`
        <qti-assessment-item>
          <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="point">
            <qti-area-mapping upper-bound="4">
              <qti-area-map-entry shape="circle" coords="100,100,10" mapped-value="2"/>
              <qti-area-map-entry shape="circle" coords="200,200,10" mapped-value="3"/>
            </qti-area-mapping>
          </qti-response-declaration>
          <qti-item-body>
            <qti-select-point-interaction response-identifier="RESPONSE" max-choices="0"/>
          </qti-item-body>
          <qti-response-processing template="map_response_point"/>
        </qti-assessment-item>
      `);

      expect(inferResponseMaxScore(itemDoc, 'RESPONSE')).toBe(4);
    });

    test.each([
      ['2', 5],
      ['3', 6],
      ['4294967296', 4294967299],
    ])('fills points beyond the best areas with a positive default, with max-choices %s', (maxChoices, expected) => {
      const itemDoc = parseXML(`
        <qti-assessment-item>
          <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="point">
            <qti-area-mapping default-value="1">
              <qti-area-map-entry shape="circle" coords="100,100,10" mapped-value="2"/>
              <qti-area-map-entry shape="circle" coords="200,200,10" mapped-value="3"/>
              <qti-area-map-entry shape="circle" coords="300,300,10" mapped-value="0.5"/>
            </qti-area-mapping>
          </qti-response-declaration>
          <qti-item-body>
            <qti-select-point-interaction response-identifier="RESPONSE" max-choices="${maxChoices}"/>
          </qti-item-body>
          <qti-response-processing template="map_response_point"/>
        </qti-assessment-item>
      `);

      expect(inferResponseMaxScore(itemDoc, 'RESPONSE')).toBe(expected);
    });

  });

  describe('Mapping with map-entries', () => {
    test('should return max of mapped values for single cardinality', () => {
      const itemDoc = parseXML(`
        <qti-assessment-item>
          <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
            <qti-correct-response>
              <qti-value>A</qti-value>
            </qti-correct-response>
            <qti-mapping>
              <qti-map-entry map-key="A" mapped-value="1"/>
              <qti-map-entry map-key="B" mapped-value="2"/>
            </qti-mapping>
          </qti-response-declaration>
        </qti-assessment-item>
      `);

      const result = inferResponseMaxScore(itemDoc, 'RESPONSE');
      expect(result).toBe(2); // max of 1, 2 for single cardinality
    });

    test('should return max of mapped values for single cardinality text entry with partial credit', () => {
      // This is the Richard III text entry example where "York" = 1, "york" = 0.5
      // With single cardinality, only one answer can be given, so maxScore = 1 (not 1.5)
      const itemDoc = parseXML(`
        <qti-assessment-item>
          <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string">
            <qti-correct-response>
              <qti-value>York</qti-value>
            </qti-correct-response>
            <qti-mapping default-value="0">
              <qti-map-entry map-key="York" mapped-value="1"/>
              <qti-map-entry map-key="york" mapped-value="0.5"/>
            </qti-mapping>
          </qti-response-declaration>
          <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/map_response.xml"/>
        </qti-assessment-item>
      `);

      const result = inferResponseMaxScore(itemDoc, 'RESPONSE');
      expect(result).toBe(1); // max of 1, 0.5 for single cardinality (not sum of 1.5)
    });

    test('should return sum of mapped values for multiple cardinality', () => {
      const itemDoc = parseXML(`
        <qti-assessment-item>
          <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier">
            <qti-correct-response>
              <qti-value>A</qti-value>
              <qti-value>B</qti-value>
            </qti-correct-response>
            <qti-mapping>
              <qti-map-entry map-key="A" mapped-value="1"/>
              <qti-map-entry map-key="B" mapped-value="2"/>
            </qti-mapping>
          </qti-response-declaration>
          <qti-item-body>
            <qti-choice-interaction response-identifier="RESPONSE" max-choices="0">
              <qti-simple-choice identifier="A">A</qti-simple-choice>
              <qti-simple-choice identifier="B">B</qti-simple-choice>
            </qti-choice-interaction>
          </qti-item-body>
        </qti-assessment-item>
      `);

      const result = inferResponseMaxScore(itemDoc, 'RESPONSE');
      expect(result).toBe(3); // sum: 1 + 2 for multiple cardinality
    });

    test('makes no guess for multiple cardinality with a positive default and no upper-bound', () => {
      const itemDoc = parseXML(`
        <qti-assessment-item>
          <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="string">
            <qti-mapping default-value="0.5">
              <qti-map-entry map-key="A" mapped-value="1"/>
            </qti-mapping>
          </qti-response-declaration>
        </qti-assessment-item>
      `);

      // Every unmapped value earns the default, so there is no limit
      expect(inferResponseMaxScore(itemDoc, 'RESPONSE')).toBeNull();
    });

    test('maps unmapped choices to a positive default', () => {
      const itemDoc = parseXML(`
        <qti-assessment-item>
          <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier">
            <qti-mapping default-value="0.5" upper-bound="4">
              <qti-map-entry map-key="A" mapped-value="1"/>
            </qti-mapping>
          </qti-response-declaration>
          <qti-item-body>
            <qti-choice-interaction response-identifier="RESPONSE" max-choices="0">
              <qti-simple-choice identifier="A">A</qti-simple-choice>
              <qti-simple-choice identifier="B">B</qti-simple-choice>
              <qti-simple-choice identifier="C">C</qti-simple-choice>
              <qti-simple-choice identifier="D">D</qti-simple-choice>
            </qti-choice-interaction>
          </qti-item-body>
        </qti-assessment-item>
      `);

      // A (1) plus B, C and D at the default (0.5 each)
      expect(inferResponseMaxScore(itemDoc, 'RESPONSE')).toBe(2.5);
    });

    test('should return sum of positive mapped values for multiple cardinality with lower-bound', () => {
      const itemDoc = parseXML(`
        <qti-assessment-item>
          <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier">
            <qti-correct-response>
              <qti-value>A</qti-value>
            </qti-correct-response>
            <qti-mapping lower-bound="0">
              <qti-map-entry map-key="A" mapped-value="2"/>
              <qti-map-entry map-key="B" mapped-value="-1"/>
              <qti-map-entry map-key="C" mapped-value="1"/>
            </qti-mapping>
          </qti-response-declaration>
          <qti-item-body>
            <qti-choice-interaction response-identifier="RESPONSE" max-choices="0">
              <qti-simple-choice identifier="A">A</qti-simple-choice>
              <qti-simple-choice identifier="B">B</qti-simple-choice>
              <qti-simple-choice identifier="C">C</qti-simple-choice>
            </qti-choice-interaction>
          </qti-item-body>
        </qti-assessment-item>
      `);

      const result = inferResponseMaxScore(itemDoc, 'RESPONSE');
      expect(result).toBe(3); // sum of positive values: 2 + 1 for multiple cardinality
    });

    test('should return max of positive mapped values for single cardinality with lower-bound', () => {
      const itemDoc = parseXML(`
        <qti-assessment-item>
          <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
            <qti-correct-response>
              <qti-value>A</qti-value>
            </qti-correct-response>
            <qti-mapping lower-bound="0">
              <qti-map-entry map-key="A" mapped-value="2"/>
              <qti-map-entry map-key="B" mapped-value="-1"/>
            </qti-mapping>
          </qti-response-declaration>
        </qti-assessment-item>
      `);

      const result = inferResponseMaxScore(itemDoc, 'RESPONSE');
      expect(result).toBe(2); // max positive value for single cardinality
    });
  });

  describe('Choice max-choices', () => {
    const selectItem = (maxChoices: string) => parseXML(`
      <qti-assessment-item>
        <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier">
          <qti-mapping default-value="-1" lower-bound="0">
            <qti-map-entry map-key="A" mapped-value="1"/>
            <qti-map-entry map-key="B" mapped-value="2"/>
            <qti-map-entry map-key="C" mapped-value="3"/>
          </qti-mapping>
        </qti-response-declaration>
        <qti-item-body>
          <qti-choice-interaction response-identifier="RESPONSE" max-choices="${maxChoices}">
            <qti-simple-choice identifier="A">A</qti-simple-choice>
            <qti-simple-choice identifier="B">B</qti-simple-choice>
            <qti-simple-choice identifier="C">C</qti-simple-choice>
            <qti-simple-choice identifier="D">D</qti-simple-choice>
          </qti-choice-interaction>
        </qti-item-body>
      </qti-assessment-item>
    `);

    test('sums the best max-choices positive values', () => {
      expect(inferResponseMaxScore(selectItem('2'), 'RESPONSE')).toBe(5);
    });

    test('sums every positive value when max-choices is 0 or allows them all', () => {
      expect(inferResponseMaxScore(selectItem('0'), 'RESPONSE')).toBe(6);
      expect(inferResponseMaxScore(selectItem('4'), 'RESPONSE')).toBe(6);
    });
  });

  describe('Hottext max-choices', () => {
    test('sums the best max-choices positive values', () => {
      const itemDoc = parseXML(`
        <qti-assessment-item>
          <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier">
            <qti-mapping default-value="-1" lower-bound="0">
              <qti-map-entry map-key="H1" mapped-value="1"/>
              <qti-map-entry map-key="H2" mapped-value="1"/>
              <qti-map-entry map-key="H3" mapped-value="1"/>
            </qti-mapping>
          </qti-response-declaration>
          <qti-item-body>
            <qti-hottext-interaction response-identifier="RESPONSE" max-choices="2">
              <p>
                <qti-hottext identifier="H1">one</qti-hottext>
                <qti-hottext identifier="H2">two</qti-hottext>
                <qti-hottext identifier="H3">three</qti-hottext>
                <qti-hottext identifier="H4">four</qti-hottext>
              </p>
            </qti-hottext-interaction>
          </qti-item-body>
        </qti-assessment-item>
      `);

      expect(inferResponseMaxScore(itemDoc, 'RESPONSE')).toBe(2);
    });
  });

  describe('Hotspot max-choices', () => {
    const hotspotItem = (attrs: string) => parseXML(`
      <qti-assessment-item>
        <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier">
          <qti-mapping default-value="-1" lower-bound="0">
            <qti-map-entry map-key="H1" mapped-value="1"/>
            <qti-map-entry map-key="H2" mapped-value="2"/>
            <qti-map-entry map-key="H3" mapped-value="3"/>
          </qti-mapping>
        </qti-response-declaration>
        <qti-item-body>
          <qti-hotspot-interaction response-identifier="RESPONSE" ${attrs}>
            <object type="image/png" data="map.png" width="400" height="100"></object>
            <qti-hotspot-choice identifier="H1" shape="circle" coords="50,50,20"/>
            <qti-hotspot-choice identifier="H2" shape="circle" coords="150,50,20"/>
            <qti-hotspot-choice identifier="H3" shape="circle" coords="250,50,20"/>
            <qti-hotspot-choice identifier="H4" shape="circle" coords="350,50,20"/>
          </qti-hotspot-interaction>
        </qti-item-body>
      </qti-assessment-item>
    `);

    test('sums the best max-choices positive values', () => {
      expect(inferResponseMaxScore(hotspotItem('max-choices="2"'), 'RESPONSE')).toBe(5);
    });

    test('defaults max-choices to 1', () => {
      expect(inferResponseMaxScore(hotspotItem(''), 'RESPONSE')).toBe(3);
    });

    test('sums every positive value when max-choices is 0', () => {
      expect(inferResponseMaxScore(hotspotItem('max-choices="0"'), 'RESPONSE')).toBe(6);
    });
  });

  describe('Select point max-choices', () => {
    const selectPointItem = (maxChoices: string, defaultValue = '0') => parseXML(`
      <qti-assessment-item>
        <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="point">
          <qti-area-mapping default-value="${defaultValue}">
            <qti-area-map-entry shape="circle" coords="100,100,10" mapped-value="1"/>
            <qti-area-map-entry shape="circle" coords="200,200,10" mapped-value="1"/>
          </qti-area-mapping>
        </qti-response-declaration>
        <qti-item-body>
          <qti-select-point-interaction response-identifier="RESPONSE" max-choices="${maxChoices}"/>
        </qti-item-body>
        <qti-response-processing template="map_response_point"/>
      </qti-assessment-item>
    `);

    test('sums the best max-choices areas', () => {
      expect(inferResponseMaxScore(selectPointItem('1'), 'RESPONSE')).toBe(1);
      expect(inferResponseMaxScore(selectPointItem('0'), 'RESPONSE')).toBe(2);
    });

    test('counts points outside the areas at a positive default', () => {
      expect(inferResponseMaxScore(selectPointItem('3', '0.5'), 'RESPONSE')).toBe(2.5);
    });

    test('has no limit without max-choices, the select point default', () => {
      const itemDoc = selectPointItem('1');
      itemDoc.getElementsByTagName('qti-select-point-interaction')[0].removeAttribute('max-choices');
      expect(inferResponseMaxScore(itemDoc, 'RESPONSE')).toBe(2);
    });

    test('falls back to the default for a negative max-choices', () => {
      expect(inferResponseMaxScore(selectPointItem('-1', '0.5'), 'RESPONSE')).toBeNull();
      expect(inferResponseMaxScore(selectPointItem('-1'), 'RESPONSE')).toBe(2);
    });
  });

  describe('Padded identifiers in a document parsed without normalizing them', () => {
    test.each([
      ['a padded map-key', ' A '],
      ['a plain map-key', 'A'],
    ])('maps a padded choice through %s', (_, mapKey) => {
      const itemDoc = parseXML(`
        <qti-assessment-item>
          <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier">
            <qti-mapping default-value="0"><qti-map-entry map-key="${mapKey}" mapped-value="2"/></qti-mapping>
          </qti-response-declaration>
          <qti-item-body>
            <qti-choice-interaction response-identifier="RESPONSE" max-choices="0">
              <qti-simple-choice identifier=" A ">A</qti-simple-choice>
              <qti-simple-choice identifier="B">B</qti-simple-choice>
            </qti-choice-interaction>
          </qti-item-body>
        </qti-assessment-item>
      `);

      expect(inferResponseMaxScore(itemDoc, 'RESPONSE')).toBe(2);
    });
  });

  describe('Multiple cardinality outside choice interactions', () => {
    test('makes no guess for a gap match mapping', () => {
      const itemDoc = parseXML(`
        <qti-assessment-item>
          <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="directedPair">
            <qti-mapping default-value="0">
              <qti-map-entry map-key="W G1" mapped-value="1"/>
              <qti-map-entry map-key="W G2" mapped-value="1"/>
            </qti-mapping>
          </qti-response-declaration>
          <qti-item-body>
            <qti-gap-match-interaction response-identifier="RESPONSE">
              <qti-gap-text identifier="W" match-max="1">winter</qti-gap-text>
              <p><qti-gap identifier="G1"/> <qti-gap identifier="G2"/></p>
            </qti-gap-match-interaction>
          </qti-item-body>
        </qti-assessment-item>
      `);

      expect(inferResponseMaxScore(itemDoc, 'RESPONSE')).toBeNull();
    });

    test('makes no guess when the response has no interaction', () => {
      const itemDoc = parseXML(`
        <qti-assessment-item>
          <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier">
            <qti-mapping><qti-map-entry map-key="A" mapped-value="1"/></qti-mapping>
          </qti-response-declaration>
        </qti-assessment-item>
      `);

      expect(inferResponseMaxScore(itemDoc, 'RESPONSE')).toBeNull();
    });
  });
});
