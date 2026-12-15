/* spell-checker: ignore DPAIR */
import { DOMParser } from '@xmldom/xmldom';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { initializeState } from './initializeState.js';

// from https://www.imsglobal.org/spec/qti/v3p0/impl#h.hs6z9wmqtzq7
const minimalItemXml = `<?xml version="1.0" encoding="UTF-8"?>
  <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation=" http://www.imsglobal.org/xsd/imsqtiasi_v3p0
  https://purl.imsglobal.org/spec/qti/v3p0/schema/xsd/imsqti_asiv3p0p1_v1p0.xsd"
  identifier="template_digging" title="Digging a Hole"
  adaptive="false" time-dependent="false" xml:lang="en" >
    <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="float"/>
    <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float"/>

    <qti-template-declaration identifier="PEOPLE" cardinality="single" base-type="string" math-variable="false" param-variable="false"/>
    <qti-template-declaration identifier="A" cardinality="single" base-type="integer" math-variable="false" param-variable="false"/>
    <qti-template-declaration identifier="B" cardinality="single" base-type="integer" math-variable="false" param-variable="false"/>
    <qti-template-declaration identifier="MIN" cardinality="single" base-type="integer" math-variable="false" param-variable="false"/>

    <qti-template-processing>
      <qti-set-template-value identifier="PEOPLE">
        <qti-random>
          <qti-multiple>
            <qti-base-value base-type="string">men</qti-base-value>
            <qti-base-value base-type="string">women</qti-base-value>
            <qti-base-value base-type="string">children</qti-base-value>
          </qti-multiple>
        </qti-random>
      </qti-set-template-value>
      <qti-set-template-value identifier="A">
        <qti-random-integer min="2" max="4"/>
      </qti-set-template-value>
      <qti-template-condition>
        <qti-template-if>
          <qti-match>
            <qti-variable identifier="A"/>
            <qti-base-value base-type="integer">2</qti-base-value>
          </qti-match>
          <qti-set-template-value identifier="B">
            <qti-random-integer min="4" max="12" step="2"/>
          </qti-set-template-value>
        </qti-template-if>
        <qti-template-else-if>
          <qti-match>
            <qti-variable identifier="A"/>
            <qti-base-value base-type="integer">3</qti-base-value>
          </qti-match>
          <qti-set-template-value identifier="B">
            <qti-random>
              <qti-multiple>
                <qti-base-value base-type="integer">6</qti-base-value>
                <qti-base-value base-type="integer">12</qti-base-value>
              </qti-multiple>
            </qti-random>
          </qti-set-template-value>
        </qti-template-else-if>
        <qti-template-else>
          <qti-set-template-value identifier="B">
            <qti-random>
              <qti-multiple>
                <qti-base-value base-type="integer">8</qti-base-value>
                <qti-base-value base-type="integer">12</qti-base-value>
              </qti-multiple>
            </qti-random>
          </qti-set-template-value>
        </qti-template-else>
      </qti-template-condition>
      <qti-set-template-value identifier="MIN">
        <qti-integer-divide>
          <qti-base-value base-type="integer">120</qti-base-value>
          <qti-variable identifier="A"/>
        </qti-integer-divide>
      </qti-set-template-value>
      <qti-set-correct-response identifier="RESPONSE">
        <qti-integer-to-float>
          <qti-integer-divide>
            <qti-base-value base-type="integer">120</qti-base-value>
            <qti-variable identifier="B"/>
          </qti-integer-divide>
        </qti-integer-to-float>
      </qti-set-correct-response>
    </qti-template-processing>

    <qti-item-body>
      <p>If it takes <qti-printed-variable identifier="A"/>
      <qti-printed-variable identifier="PEOPLE"/>
      <qti-printed-variable identifier="MIN"/>
      minutes to dig a hole, how long would it take
      <qti-printed-variable identifier="B"/>
      <qti-printed-variable identifier="PEOPLE"/>
      to dig a similar hole?</p>
      <p>Answer: <qti-text-entry-interaction response-identifier="RESPONSE" expected-length="8"/> minutes.</p>
    </qti-item-body>

    <qti-response-processing
    template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct.xml"/>
  </qti-assessment-item>
`;

describe('initializeState', () => {
  const parser = new DOMParser();

  describe('Basic Initialization', () => {
    test('returns initial state with not_attempted completion status', () => {
      const itemDoc = parser.parseFromString(minimalItemXml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.completionStatus).toBe('not_attempted');
      expect(state.variables).toBeDefined();
      expect(typeof state.variables).toBe('object');
    });

    test('initializes item with no template declarations', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="no-templates" title="No Templates">
          <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string"/>
          <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float"/>
          <qti-item-body>
            <p>Simple item</p>
          </qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.completionStatus).toBe('not_attempted');
      expect(state.variables).toBeDefined();
    });

    test('initializes item with template declarations but no template processing', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="templates-no-processing" title="Templates No Processing">
          <qti-template-declaration identifier="VAR1" cardinality="single" base-type="integer"/>
          <qti-template-declaration identifier="VAR2" cardinality="single" base-type="string"/>
          <qti-item-body>
            <p>Simple item</p>
          </qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.completionStatus).toBe('not_attempted');
      expect(state.variables.VAR1).toBeUndefined();
      expect(state.variables.VAR2).toBeUndefined();
    });
  });

  describe('Template Declarations - Base Types', () => {
    test('declares template variable with boolean base type', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="template-boolean" title="Boolean Template">
          <qti-template-declaration identifier="BOOL_VAR" cardinality="single" base-type="boolean"/>
          <qti-template-processing>
            <qti-set-template-value identifier="BOOL_VAR">
              <qti-base-value base-type="boolean">true</qti-base-value>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.BOOL_VAR).toBe(true);
    });

    test('declares template variable with integer base type', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="template-integer" title="Integer Template">
          <qti-template-declaration identifier="INT_VAR" cardinality="single" base-type="integer"/>
          <qti-template-processing>
            <qti-set-template-value identifier="INT_VAR">
              <qti-base-value base-type="integer">42</qti-base-value>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.INT_VAR).toBe(42);
    });

    test('declares template variable with float base type', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="template-float" title="Float Template">
          <qti-template-declaration identifier="FLOAT_VAR" cardinality="single" base-type="float"/>
          <qti-template-processing>
            <qti-set-template-value identifier="FLOAT_VAR">
              <qti-base-value base-type="float">3.14159</qti-base-value>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.FLOAT_VAR).toBe(3.14159);
    });

    test('declares template variable with string base type', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="template-string" title="String Template">
          <qti-template-declaration identifier="STR_VAR" cardinality="single" base-type="string"/>
          <qti-template-processing>
            <qti-set-template-value identifier="STR_VAR">
              <qti-base-value base-type="string">Hello World</qti-base-value>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.STR_VAR).toBe('Hello World');
    });

    test('declares template variable with point base type', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="template-point" title="Point Template">
          <qti-template-declaration identifier="POINT_VAR" cardinality="single" base-type="point"/>
          <qti-template-processing>
            <qti-set-template-value identifier="POINT_VAR">
              <qti-base-value base-type="point">100 200</qti-base-value>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.POINT_VAR).toBe('100 200');
    });

    test('declares template variable with directedPair base type', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="template-directed-pair" title="DirectedPair Template">
          <qti-template-declaration identifier="DPAIR_VAR" cardinality="single" base-type="directedPair"/>
          <qti-template-processing>
            <qti-set-template-value identifier="DPAIR_VAR">
              <qti-base-value base-type="directedPair">A B</qti-base-value>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.DPAIR_VAR).toBe('A B');
    });

    test('declares template variable with pair base type', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="template-pair" title="Pair Template">
          <qti-template-declaration identifier="PAIR_VAR" cardinality="single" base-type="pair"/>
          <qti-template-processing>
            <qti-set-template-value identifier="PAIR_VAR">
              <qti-base-value base-type="pair">A B</qti-base-value>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.PAIR_VAR).toBe('A B');
    });

    test('declares template variable with duration base type', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="template-duration" title="Duration Template">
          <qti-template-declaration identifier="DUR_VAR" cardinality="single" base-type="duration"/>
          <qti-template-processing>
            <qti-set-template-value identifier="DUR_VAR">
              <qti-base-value base-type="duration">120.5</qti-base-value>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.DUR_VAR).toBe(120.5);
    });

    test('declares template variable with file base type', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="template-file" title="File Template">
          <qti-template-declaration identifier="FILE_VAR" cardinality="single" base-type="file"/>
          <qti-template-processing>
            <qti-set-template-value identifier="FILE_VAR">
              <qti-base-value base-type="file">data:text/plain;base64,SGVsbG8gV29ybGQ=</qti-base-value>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.FILE_VAR).toBe('data:text/plain;base64,SGVsbG8gV29ybGQ=');
    });

    test('declares template variable with uri base type', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="template-uri" title="URI Template">
          <qti-template-declaration identifier="URI_VAR" cardinality="single" base-type="uri"/>
          <qti-template-processing>
            <qti-set-template-value identifier="URI_VAR">
              <qti-base-value base-type="uri">https://example.com/resource</qti-base-value>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.URI_VAR).toBe('https://example.com/resource');
    });
  });

  describe('Template Declarations - Cardinality Types', () => {
    test('loads template variable default values for single, multiple, and record cardinality', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="template-defaults" title="Template Defaults">
          <qti-template-declaration identifier="SINGLE_VAR" cardinality="single" base-type="integer">
            <qti-default-value><qti-value>7</qti-value></qti-default-value>
          </qti-template-declaration>
          <qti-template-declaration identifier="MULTI_VAR" cardinality="multiple" base-type="string">
            <qti-default-value><qti-value>a</qti-value><qti-value>b</qti-value></qti-default-value>
          </qti-template-declaration>
          <qti-template-declaration identifier="RECORD_VAR" cardinality="record">
            <qti-default-value>
              <qti-value field-identifier="count" base-type="integer">3</qti-value>
              <qti-value field-identifier="label" base-type="string">three</qti-value>
            </qti-default-value>
          </qti-template-declaration>
          <qti-template-declaration identifier="NO_DEFAULT" cardinality="single" base-type="integer"/>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const state = initializeState(parser.parseFromString(xml, 'text/xml'));

      expect(state.variables.SINGLE_VAR).toBe(7);
      expect(state.variables.MULTI_VAR).toEqual(['a', 'b']);
      expect(state.variables.RECORD_VAR).toEqual({ count: 3, label: 'three' });
      expect('NO_DEFAULT' in state.variables).toBe(false);
    });

    test('declares template variable with single cardinality', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="cardinality-single" title="Single Cardinality">
          <qti-template-declaration identifier="SINGLE_VAR" cardinality="single" base-type="integer"/>
          <qti-template-processing>
            <qti-set-template-value identifier="SINGLE_VAR">
              <qti-base-value base-type="integer">5</qti-base-value>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.SINGLE_VAR).toBe(5);
    });

    test('declares template variable with multiple cardinality', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="cardinality-multiple" title="Multiple Cardinality">
          <qti-template-declaration identifier="MULTI_VAR" cardinality="multiple" base-type="integer"/>
          <qti-template-processing>
            <qti-set-template-value identifier="MULTI_VAR">
              <qti-multiple>
                <qti-base-value base-type="integer">1</qti-base-value>
                <qti-base-value base-type="integer">3</qti-base-value>
                <qti-base-value base-type="integer">5</qti-base-value>
              </qti-multiple>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.MULTI_VAR).toEqual(expect.arrayContaining([1, 3, 5]));
      expect(state.variables.MULTI_VAR).toHaveLength(3);
    });

    test('declares template variable with ordered cardinality', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="cardinality-ordered" title="Ordered Cardinality">
          <qti-template-declaration identifier="ORDERED_VAR" cardinality="ordered" base-type="string"/>
          <qti-template-processing>
            <qti-set-template-value identifier="ORDERED_VAR">
              <qti-ordered>
                <qti-base-value base-type="string">first</qti-base-value>
                <qti-base-value base-type="string">second</qti-base-value>
                <qti-base-value base-type="string">third</qti-base-value>
              </qti-ordered>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.ORDERED_VAR).toEqual(['first', 'second', 'third']);
    });

    test('declares template variable with record cardinality', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="cardinality-record" title="Record Cardinality">
          <qti-template-declaration identifier="RECORD_VAR" cardinality="record"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RECORD_VAR">
              <qti-record>
                <qti-field-value field-identifier="name">
                  <qti-base-value base-type="string">John</qti-base-value>
                </qti-field-value>
                <qti-field-value field-identifier="age">
                  <qti-base-value base-type="integer">30</qti-base-value>
                </qti-field-value>
              </qti-record>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RECORD_VAR).toEqual({
        name: 'John',
        age: 30
      });
    });

    // QTI 3 §2.11.3.8: a qti-multiple with no sub-expressions is NULL
    test('declares empty multiple cardinality variable as NULL', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="empty-multiple" title="Empty Multiple">
          <qti-template-declaration identifier="EMPTY_MULTI" cardinality="multiple" base-type="integer"/>
          <qti-template-processing>
            <qti-set-template-value identifier="EMPTY_MULTI">
              <qti-multiple></qti-multiple>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.EMPTY_MULTI).toBeNull();
    });
  });

  describe('Template Processing - qti-set-template-value', () => {
    test('sets multiple template values in sequence', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="multiple-sets" title="Multiple Sets">
          <qti-template-declaration identifier="VAR1" cardinality="single" base-type="integer"/>
          <qti-template-declaration identifier="VAR2" cardinality="single" base-type="string"/>
          <qti-template-declaration identifier="VAR3" cardinality="single" base-type="boolean"/>
          <qti-template-processing>
            <qti-set-template-value identifier="VAR1">
              <qti-base-value base-type="integer">10</qti-base-value>
            </qti-set-template-value>
            <qti-set-template-value identifier="VAR2">
              <qti-base-value base-type="string">test</qti-base-value>
            </qti-set-template-value>
            <qti-set-template-value identifier="VAR3">
              <qti-base-value base-type="boolean">false</qti-base-value>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.VAR1).toBe(10);
      expect(state.variables.VAR2).toBe('test');
      expect(state.variables.VAR3).toBe(false);
    });

    test('overwrites template variable value with subsequent set', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="overwrite-value" title="Overwrite Value">
          <qti-template-declaration identifier="VAR" cardinality="single" base-type="integer"/>
          <qti-template-processing>
            <qti-set-template-value identifier="VAR">
              <qti-base-value base-type="integer">5</qti-base-value>
            </qti-set-template-value>
            <qti-set-template-value identifier="VAR">
              <qti-base-value base-type="integer">10</qti-base-value>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.VAR).toBe(10);
    });

    test('sets template value using qti-null', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="null-value" title="Null Value">
          <qti-template-declaration identifier="VAR" cardinality="single" base-type="integer"/>
          <qti-template-processing>
            <qti-set-template-value identifier="VAR">
              <qti-null/>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.VAR).toBeNull();
    });
  });

  describe('Template Processing - Randomization', () => {
    test('sets template value using qti-random-integer', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="random-integer" title="Random Integer">
          <qti-template-declaration identifier="RAND_VAR" cardinality="single" base-type="integer"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RAND_VAR">
              <qti-random-integer min="1" max="10"/>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RAND_VAR).toBeGreaterThanOrEqual(1);
      expect(state.variables.RAND_VAR).toBeLessThanOrEqual(10);
      expect(Number.isInteger(state.variables.RAND_VAR)).toBe(true);
    });

    test('sets template value using qti-random-integer with step', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="random-integer-step" title="Random Integer Step">
          <qti-template-declaration identifier="RAND_VAR" cardinality="single" base-type="integer"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RAND_VAR">
              <qti-random-integer min="2" max="10" step="2"/>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RAND_VAR).toBeGreaterThanOrEqual(2);
      expect(state.variables.RAND_VAR).toBeLessThanOrEqual(10);
      expect((state.variables.RAND_VAR as number) % 2).toBe(0);
    });

    test('sets template value using qti-random-float', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="random-float" title="Random Float">
          <qti-template-declaration identifier="RAND_VAR" cardinality="single" base-type="float"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RAND_VAR">
              <qti-random-float min="0.0" max="1.0"/>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RAND_VAR).toBeGreaterThanOrEqual(0.0);
      expect(state.variables.RAND_VAR).toBeLessThanOrEqual(1.0);
      expect(typeof state.variables.RAND_VAR).toBe('number');
    });

    test('sets template value using qti-random-float between two template variables', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="random-float-variables" title="Random Float Variables">
          <qti-template-declaration identifier="LO" cardinality="single" base-type="float"/>
          <qti-template-declaration identifier="HI" cardinality="single" base-type="float"/>
          <qti-template-declaration identifier="RAND_VAR" cardinality="single" base-type="float"/>
          <qti-template-processing>
            <qti-set-template-value identifier="LO">
              <qti-base-value base-type="float">5.5</qti-base-value>
            </qti-set-template-value>
            <qti-set-template-value identifier="HI">
              <qti-base-value base-type="float">6.5</qti-base-value>
            </qti-set-template-value>
            <qti-set-template-value identifier="RAND_VAR">
              <qti-random-float min="LO" max="HI"/>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RAND_VAR).toBeGreaterThanOrEqual(5.5);
      expect(state.variables.RAND_VAR).toBeLessThanOrEqual(6.5);
    });

    test('sets template value using qti-random from multiple container', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="random-multiple" title="Random Multiple">
          <qti-template-declaration identifier="RAND_VAR" cardinality="single" base-type="string"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RAND_VAR">
              <qti-random>
                <qti-multiple>
                  <qti-base-value base-type="string">apple</qti-base-value>
                  <qti-base-value base-type="string">banana</qti-base-value>
                  <qti-base-value base-type="string">cherry</qti-base-value>
                </qti-multiple>
              </qti-random>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(['apple', 'banana', 'cherry']).toContain(state.variables.RAND_VAR);
    });

    test('sets template value using qti-random from ordered container', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="random-ordered" title="Random Ordered">
          <qti-template-declaration identifier="RAND_VAR" cardinality="single" base-type="integer"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RAND_VAR">
              <qti-random>
                <qti-ordered>
                  <qti-base-value base-type="integer">10</qti-base-value>
                  <qti-base-value base-type="integer">20</qti-base-value>
                  <qti-base-value base-type="integer">30</qti-base-value>
                </qti-ordered>
              </qti-random>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect([10, 20, 30]).toContain(state.variables.RAND_VAR);
    });
  });

  describe('Template Processing - qti-template-condition', () => {
    test('executes qti-template-if when condition is true', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="template-if-true" title="Template If True">
          <qti-template-declaration identifier="VAR1" cardinality="single" base-type="integer"/>
          <qti-template-declaration identifier="VAR2" cardinality="single" base-type="string"/>
          <qti-template-processing>
            <qti-set-template-value identifier="VAR1">
              <qti-base-value base-type="integer">5</qti-base-value>
            </qti-set-template-value>
            <qti-template-condition>
              <qti-template-if>
                <qti-match>
                  <qti-variable identifier="VAR1"/>
                  <qti-base-value base-type="integer">5</qti-base-value>
                </qti-match>
                <qti-set-template-value identifier="VAR2">
                  <qti-base-value base-type="string">matched</qti-base-value>
                </qti-set-template-value>
              </qti-template-if>
            </qti-template-condition>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.VAR2).toBe('matched');
    });

    test('skips qti-template-if when condition is false', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="template-if-false" title="Template If False">
          <qti-template-declaration identifier="VAR1" cardinality="single" base-type="integer"/>
          <qti-template-declaration identifier="VAR2" cardinality="single" base-type="string"/>
          <qti-template-processing>
            <qti-set-template-value identifier="VAR1">
              <qti-base-value base-type="integer">10</qti-base-value>
            </qti-set-template-value>
            <qti-template-condition>
              <qti-template-if>
                <qti-match>
                  <qti-variable identifier="VAR1"/>
                  <qti-base-value base-type="integer">5</qti-base-value>
                </qti-match>
                <qti-set-template-value identifier="VAR2">
                  <qti-base-value base-type="string">matched</qti-base-value>
                </qti-set-template-value>
              </qti-template-if>
            </qti-template-condition>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.VAR2).toBeUndefined();
    });

    test('executes qti-template-else-if when first condition is false and else-if is true', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="template-else-if" title="Template Else If">
          <qti-template-declaration identifier="VAR1" cardinality="single" base-type="integer"/>
          <qti-template-declaration identifier="VAR2" cardinality="single" base-type="string"/>
          <qti-template-processing>
            <qti-set-template-value identifier="VAR1">
              <qti-base-value base-type="integer">10</qti-base-value>
            </qti-set-template-value>
            <qti-template-condition>
              <qti-template-if>
                <qti-match>
                  <qti-variable identifier="VAR1"/>
                  <qti-base-value base-type="integer">5</qti-base-value>
                </qti-match>
                <qti-set-template-value identifier="VAR2">
                  <qti-base-value base-type="string">five</qti-base-value>
                </qti-set-template-value>
              </qti-template-if>
              <qti-template-else-if>
                <qti-match>
                  <qti-variable identifier="VAR1"/>
                  <qti-base-value base-type="integer">10</qti-base-value>
                </qti-match>
                <qti-set-template-value identifier="VAR2">
                  <qti-base-value base-type="string">ten</qti-base-value>
                </qti-set-template-value>
              </qti-template-else-if>
            </qti-template-condition>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.VAR2).toBe('ten');
    });

    test('executes qti-template-else when all conditions are false', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="template-else" title="Template Else">
          <qti-template-declaration identifier="VAR1" cardinality="single" base-type="integer"/>
          <qti-template-declaration identifier="VAR2" cardinality="single" base-type="string"/>
          <qti-template-processing>
            <qti-set-template-value identifier="VAR1">
              <qti-base-value base-type="integer">15</qti-base-value>
            </qti-set-template-value>
            <qti-template-condition>
              <qti-template-if>
                <qti-match>
                  <qti-variable identifier="VAR1"/>
                  <qti-base-value base-type="integer">5</qti-base-value>
                </qti-match>
                <qti-set-template-value identifier="VAR2">
                  <qti-base-value base-type="string">five</qti-base-value>
                </qti-set-template-value>
              </qti-template-if>
              <qti-template-else-if>
                <qti-match>
                  <qti-variable identifier="VAR1"/>
                  <qti-base-value base-type="integer">10</qti-base-value>
                </qti-match>
                <qti-set-template-value identifier="VAR2">
                  <qti-base-value base-type="string">ten</qti-base-value>
                </qti-set-template-value>
              </qti-template-else-if>
              <qti-template-else>
                <qti-set-template-value identifier="VAR2">
                  <qti-base-value base-type="string">other</qti-base-value>
                </qti-set-template-value>
              </qti-template-else>
            </qti-template-condition>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.VAR2).toBe('other');
    });

    test('handles multiple qti-template-else-if clauses', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="multiple-else-if" title="Multiple Else If">
          <qti-template-declaration identifier="VAR1" cardinality="single" base-type="integer"/>
          <qti-template-declaration identifier="VAR2" cardinality="single" base-type="string"/>
          <qti-template-processing>
            <qti-set-template-value identifier="VAR1">
              <qti-base-value base-type="integer">20</qti-base-value>
            </qti-set-template-value>
            <qti-template-condition>
              <qti-template-if>
                <qti-match>
                  <qti-variable identifier="VAR1"/>
                  <qti-base-value base-type="integer">5</qti-base-value>
                </qti-match>
                <qti-set-template-value identifier="VAR2">
                  <qti-base-value base-type="string">five</qti-base-value>
                </qti-set-template-value>
              </qti-template-if>
              <qti-template-else-if>
                <qti-match>
                  <qti-variable identifier="VAR1"/>
                  <qti-base-value base-type="integer">10</qti-base-value>
                </qti-match>
                <qti-set-template-value identifier="VAR2">
                  <qti-base-value base-type="string">ten</qti-base-value>
                </qti-set-template-value>
              </qti-template-else-if>
              <qti-template-else-if>
                <qti-match>
                  <qti-variable identifier="VAR1"/>
                  <qti-base-value base-type="integer">20</qti-base-value>
                </qti-match>
                <qti-set-template-value identifier="VAR2">
                  <qti-base-value base-type="string">twenty</qti-base-value>
                </qti-set-template-value>
              </qti-template-else-if>
              <qti-template-else>
                <qti-set-template-value identifier="VAR2">
                  <qti-base-value base-type="string">other</qti-base-value>
                </qti-set-template-value>
              </qti-template-else>
            </qti-template-condition>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.VAR2).toBe('twenty');
    });

    test('handles nested qti-template-condition', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="nested-conditions" title="Nested Conditions">
          <qti-template-declaration identifier="VAR1" cardinality="single" base-type="integer"/>
          <qti-template-declaration identifier="VAR2" cardinality="single" base-type="integer"/>
          <qti-template-declaration identifier="RESULT" cardinality="single" base-type="string"/>
          <qti-template-processing>
            <qti-set-template-value identifier="VAR1">
              <qti-base-value base-type="integer">5</qti-base-value>
            </qti-set-template-value>
            <qti-set-template-value identifier="VAR2">
              <qti-base-value base-type="integer">10</qti-base-value>
            </qti-set-template-value>
            <qti-template-condition>
              <qti-template-if>
                <qti-match>
                  <qti-variable identifier="VAR1"/>
                  <qti-base-value base-type="integer">5</qti-base-value>
                </qti-match>
                <qti-template-condition>
                  <qti-template-if>
                    <qti-match>
                      <qti-variable identifier="VAR2"/>
                      <qti-base-value base-type="integer">10</qti-base-value>
                    </qti-match>
                    <qti-set-template-value identifier="RESULT">
                      <qti-base-value base-type="string">both-match</qti-base-value>
                    </qti-set-template-value>
                  </qti-template-if>
                </qti-template-condition>
              </qti-template-if>
            </qti-template-condition>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESULT).toBe('both-match');
    });
  });

  describe('Template Processing - qti-template-constraint', () => {
    test('continues processing when constraint is satisfied', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="constraint-satisfied" title="Constraint Satisfied">
          <qti-template-declaration identifier="VAR1" cardinality="single" base-type="integer"/>
          <qti-template-declaration identifier="VAR2" cardinality="single" base-type="string"/>
          <qti-template-processing>
            <qti-set-template-value identifier="VAR1">
              <qti-base-value base-type="integer">10</qti-base-value>
            </qti-set-template-value>
            <qti-template-constraint>
              <qti-gt>
                <qti-variable identifier="VAR1"/>
                <qti-base-value base-type="integer">5</qti-base-value>
              </qti-gt>
            </qti-template-constraint>
            <qti-set-template-value identifier="VAR2">
              <qti-base-value base-type="string">constraint-passed</qti-base-value>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.VAR2).toBe('constraint-passed');
    });

    test('restarts template processing when constraint is not satisfied', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="constraint-retry" title="Constraint Retry">
          <qti-template-declaration identifier="RAND_VAR" cardinality="single" base-type="integer"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RAND_VAR">
              <qti-random-integer min="1" max="20"/>
            </qti-set-template-value>
            <qti-template-constraint>
              <qti-gt>
                <qti-variable identifier="RAND_VAR"/>
                <qti-base-value base-type="integer">15</qti-base-value>
              </qti-gt>
            </qti-template-constraint>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      // The constraint should keep restarting until RAND_VAR > 15
      expect(state.variables.RAND_VAR).toBeGreaterThan(15);
    });

    test('handles multiple constraints in sequence', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="multiple-constraints" title="Multiple Constraints">
          <qti-template-declaration identifier="VAR1" cardinality="single" base-type="integer"/>
          <qti-template-declaration identifier="VAR2" cardinality="single" base-type="integer"/>
          <qti-template-processing>
            <qti-set-template-value identifier="VAR1">
              <qti-random-integer min="1" max="100"/>
            </qti-set-template-value>
            <qti-template-constraint>
              <qti-gt>
                <qti-variable identifier="VAR1"/>
                <qti-base-value base-type="integer">50</qti-base-value>
              </qti-gt>
            </qti-template-constraint>
            <qti-set-template-value identifier="VAR2">
              <qti-random-integer min="1" max="100"/>
            </qti-set-template-value>
            <qti-template-constraint>
              <qti-lt>
                <qti-variable identifier="VAR2"/>
                <qti-base-value base-type="integer">50</qti-base-value>
              </qti-lt>
            </qti-template-constraint>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.VAR1).toBeGreaterThan(50);
      expect(state.variables.VAR2).toBeLessThan(50);
    });

    test('handles constraint with complex boolean expression', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="complex-constraint" title="Complex Constraint">
          <qti-template-declaration identifier="VAR1" cardinality="single" base-type="integer"/>
          <qti-template-declaration identifier="VAR2" cardinality="single" base-type="integer"/>
          <qti-template-processing>
            <qti-set-template-value identifier="VAR1">
              <qti-random-integer min="1" max="20"/>
            </qti-set-template-value>
            <qti-set-template-value identifier="VAR2">
              <qti-random-integer min="1" max="20"/>
            </qti-set-template-value>
            <qti-template-constraint>
              <qti-and>
                <qti-gt>
                  <qti-variable identifier="VAR1"/>
                  <qti-base-value base-type="integer">10</qti-base-value>
                </qti-gt>
                <qti-not>
                  <qti-equal>
                    <qti-variable identifier="VAR1"/>
                    <qti-variable identifier="VAR2"/>
                  </qti-equal>
                </qti-not>
              </qti-and>
            </qti-template-constraint>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.VAR1).toBeGreaterThan(10);
      expect(state.variables.VAR1).not.toBe(state.variables.VAR2);
    });
  });

  describe('Template Processing - qti-exit-template', () => {
    test('exits template processing when exit-template is encountered', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="exit-template" title="Exit Template">
          <qti-template-declaration identifier="VAR1" cardinality="single" base-type="integer"/>
          <qti-template-declaration identifier="VAR2" cardinality="single" base-type="integer"/>
          <qti-template-processing>
            <qti-set-template-value identifier="VAR1">
              <qti-base-value base-type="integer">10</qti-base-value>
            </qti-set-template-value>
            <qti-exit-template/>
            <qti-set-template-value identifier="VAR2">
              <qti-base-value base-type="integer">20</qti-base-value>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.VAR1).toBe(10);
      expect(state.variables.VAR2).toBeUndefined();
    });

    test('exits template processing conditionally', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="conditional-exit" title="Conditional Exit">
          <qti-template-declaration identifier="VAR1" cardinality="single" base-type="integer"/>
          <qti-template-declaration identifier="VAR2" cardinality="single" base-type="string"/>
          <qti-template-processing>
            <qti-set-template-value identifier="VAR1">
              <qti-base-value base-type="integer">5</qti-base-value>
            </qti-set-template-value>
            <qti-template-condition>
              <qti-template-if>
                <qti-match>
                  <qti-variable identifier="VAR1"/>
                  <qti-base-value base-type="integer">5</qti-base-value>
                </qti-match>
                <qti-exit-template/>
              </qti-template-if>
            </qti-template-condition>
            <qti-set-template-value identifier="VAR2">
              <qti-base-value base-type="string">should-not-set</qti-base-value>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.VAR1).toBe(5);
      expect(state.variables.VAR2).toBeUndefined();
    });

    test('does not exit when exit-template is in false branch', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="no-exit" title="No Exit">
          <qti-template-declaration identifier="VAR1" cardinality="single" base-type="integer"/>
          <qti-template-declaration identifier="VAR2" cardinality="single" base-type="string"/>
          <qti-template-processing>
            <qti-set-template-value identifier="VAR1">
              <qti-base-value base-type="integer">10</qti-base-value>
            </qti-set-template-value>
            <qti-template-condition>
              <qti-template-if>
                <qti-match>
                  <qti-variable identifier="VAR1"/>
                  <qti-base-value base-type="integer">5</qti-base-value>
                </qti-match>
                <qti-exit-template/>
              </qti-template-if>
            </qti-template-condition>
            <qti-set-template-value identifier="VAR2">
              <qti-base-value base-type="string">should-set</qti-base-value>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.VAR1).toBe(10);
      expect(state.variables.VAR2).toBe('should-set');
    });
  });

  describe('Template Processing - Variable References', () => {
    test('references template variable in expression', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="variable-reference" title="Variable Reference">
          <qti-template-declaration identifier="VAR1" cardinality="single" base-type="integer"/>
          <qti-template-declaration identifier="VAR2" cardinality="single" base-type="integer"/>
          <qti-template-processing>
            <qti-set-template-value identifier="VAR1">
              <qti-base-value base-type="integer">10</qti-base-value>
            </qti-set-template-value>
            <qti-set-template-value identifier="VAR2">
              <qti-variable identifier="VAR1"/>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.VAR2).toBe(10);
    });

    test('uses template variable in mathematical expression', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="variable-in-math" title="Variable in Math">
          <qti-template-declaration identifier="VAR1" cardinality="single" base-type="integer"/>
          <qti-template-declaration identifier="VAR2" cardinality="single" base-type="integer"/>
          <qti-template-processing>
            <qti-set-template-value identifier="VAR1">
              <qti-base-value base-type="integer">5</qti-base-value>
            </qti-set-template-value>
            <qti-set-template-value identifier="VAR2">
              <qti-sum>
                <qti-variable identifier="VAR1"/>
                <qti-base-value base-type="integer">10</qti-base-value>
              </qti-sum>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.VAR2).toBe(15);
    });

    test('chains multiple variable references', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="chained-variables" title="Chained Variables">
          <qti-template-declaration identifier="VAR1" cardinality="single" base-type="integer"/>
          <qti-template-declaration identifier="VAR2" cardinality="single" base-type="integer"/>
          <qti-template-declaration identifier="VAR3" cardinality="single" base-type="integer"/>
          <qti-template-processing>
            <qti-set-template-value identifier="VAR1">
              <qti-base-value base-type="integer">2</qti-base-value>
            </qti-set-template-value>
            <qti-set-template-value identifier="VAR2">
              <qti-product>
                <qti-variable identifier="VAR1"/>
                <qti-base-value base-type="integer">3</qti-base-value>
              </qti-product>
            </qti-set-template-value>
            <qti-set-template-value identifier="VAR3">
              <qti-sum>
                <qti-variable identifier="VAR1"/>
                <qti-variable identifier="VAR2"/>
              </qti-sum>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.VAR1).toBe(2);
      expect(state.variables.VAR2).toBe(6);
      expect(state.variables.VAR3).toBe(8);
    });
  });

  describe('Mathematical Operators', () => {
    test('evaluates qti-sum operator', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="sum-operator" title="Sum Operator">
          <qti-template-declaration identifier="RESULT" cardinality="single" base-type="integer"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RESULT">
              <qti-sum>
                <qti-base-value base-type="integer">10</qti-base-value>
                <qti-base-value base-type="integer">20</qti-base-value>
                <qti-base-value base-type="integer">30</qti-base-value>
              </qti-sum>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESULT).toBe(60);
    });

    test('evaluates qti-product operator', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="product-operator" title="Product Operator">
          <qti-template-declaration identifier="RESULT" cardinality="single" base-type="integer"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RESULT">
              <qti-product>
                <qti-base-value base-type="integer">2</qti-base-value>
                <qti-base-value base-type="integer">3</qti-base-value>
                <qti-base-value base-type="integer">4</qti-base-value>
              </qti-product>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESULT).toBe(24);
    });

    test('evaluates qti-subtract operator', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="subtract-operator" title="Subtract Operator">
          <qti-template-declaration identifier="RESULT" cardinality="single" base-type="integer"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RESULT">
              <qti-subtract>
                <qti-base-value base-type="integer">50</qti-base-value>
                <qti-base-value base-type="integer">20</qti-base-value>
              </qti-subtract>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESULT).toBe(30);
    });

    test('evaluates qti-divide operator', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="divide-operator" title="Divide Operator">
          <qti-template-declaration identifier="RESULT" cardinality="single" base-type="float"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RESULT">
              <qti-divide>
                <qti-base-value base-type="float">100.0</qti-base-value>
                <qti-base-value base-type="float">4.0</qti-base-value>
              </qti-divide>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESULT).toBe(25.0);
    });

    test('evaluates qti-integer-divide operator', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="integer-divide-operator" title="Integer Divide Operator">
          <qti-template-declaration identifier="RESULT" cardinality="single" base-type="integer"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RESULT">
              <qti-integer-divide>
                <qti-base-value base-type="integer">25</qti-base-value>
                <qti-base-value base-type="integer">4</qti-base-value>
              </qti-integer-divide>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESULT).toBe(6);
    });

    test('evaluates qti-integer-modulus operator', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="modulus-operator" title="Modulus Operator">
          <qti-template-declaration identifier="RESULT" cardinality="single" base-type="integer"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RESULT">
              <qti-integer-modulus>
                <qti-base-value base-type="integer">25</qti-base-value>
                <qti-base-value base-type="integer">4</qti-base-value>
              </qti-integer-modulus>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESULT).toBe(1);
    });

    test('evaluates qti-truncate operator', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="truncate-operator" title="Truncate Operator">
          <qti-template-declaration identifier="RESULT" cardinality="single" base-type="integer"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RESULT">
              <qti-truncate>
                <qti-base-value base-type="float">3.7</qti-base-value>
              </qti-truncate>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESULT).toBe(3);
    });

    test('evaluates qti-round operator', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="round-operator" title="Round Operator">
          <qti-template-declaration identifier="RESULT" cardinality="single" base-type="integer"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RESULT">
              <qti-round>
                <qti-base-value base-type="float">3.5</qti-base-value>
              </qti-round>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESULT).toBe(4);
    });

    test('evaluates qti-power operator', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="power-operator" title="Power Operator">
          <qti-template-declaration identifier="RESULT" cardinality="single" base-type="float"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RESULT">
              <qti-power>
                <qti-base-value base-type="float">2.0</qti-base-value>
                <qti-base-value base-type="float">3.0</qti-base-value>
              </qti-power>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESULT).toBe(8.0);
    });

    describe('qti-min and qti-max operators', () => {
      const evaluate = (expression: string): unknown => {
        const xml = `<?xml version="1.0" encoding="UTF-8"?>
          <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
            identifier="min-max-operator" title="Min Max Operator">
            <qti-template-declaration identifier="RESULT" cardinality="single" base-type="float"/>
            <qti-template-processing>
              <qti-set-template-value identifier="RESULT">${expression}</qti-set-template-value>
            </qti-template-processing>
            <qti-item-body><p>Test</p></qti-item-body>
          </qti-assessment-item>`;

        const itemDoc = parser.parseFromString(xml, 'text/xml');
        return initializeState(itemDoc).variables.RESULT;
      };

      test('qti-max returns the greatest value', () => {
        expect(evaluate(`
          <qti-max>
            <qti-base-value base-type="float">-2</qti-base-value>
            <qti-base-value base-type="integer">3</qti-base-value>
            <qti-base-value base-type="float">1.5</qti-base-value>
          </qti-max>`)).toBe(3);
      });

      test('qti-min returns the smallest value', () => {
        expect(evaluate(`
          <qti-min>
            <qti-base-value base-type="float">-2</qti-base-value>
            <qti-base-value base-type="integer">3</qti-base-value>
            <qti-base-value base-type="float">1.5</qti-base-value>
          </qti-min>`)).toBe(-2);
      });

      test('qti-max floors a sum at 0', () => {
        expect(evaluate(`
          <qti-max>
            <qti-base-value base-type="float">0</qti-base-value>
            <qti-sum>
              <qti-base-value base-type="float">-2</qti-base-value>
              <qti-base-value base-type="float">1</qti-base-value>
            </qti-sum>
          </qti-max>`)).toBe(0);
      });

      test('includes every value of a container sub-expression', () => {
        expect(evaluate(`
          <qti-max>
            <qti-base-value base-type="integer">1</qti-base-value>
            <qti-multiple>
              <qti-base-value base-type="integer">4</qti-base-value>
              <qti-base-value base-type="integer">2</qti-base-value>
            </qti-multiple>
          </qti-max>`)).toBe(4);
        expect(evaluate(`
          <qti-min>
            <qti-base-value base-type="integer">1</qti-base-value>
            <qti-ordered>
              <qti-base-value base-type="integer">4</qti-base-value>
              <qti-base-value base-type="integer">-1</qti-base-value>
            </qti-ordered>
          </qti-min>`)).toBe(-1);
      });

      test('returns NULL when any sub-expression is NULL', () => {
        expect(evaluate(`
          <qti-max>
            <qti-base-value base-type="integer">1</qti-base-value>
            <qti-null/>
          </qti-max>`)).toBeNull();
        expect(evaluate(`
          <qti-min>
            <qti-base-value base-type="integer">1</qti-base-value>
            <qti-null/>
          </qti-min>`)).toBeNull();
      });

      test('returns NULL when any sub-expression is not numeric', () => {
        expect(evaluate(`
          <qti-max>
            <qti-base-value base-type="integer">1</qti-base-value>
            <qti-base-value base-type="string">two</qti-base-value>
          </qti-max>`)).toBeNull();
      });
    });

    describe('qti-math-constant, qti-round-to and qti-gcd', () => {
      const run = (declarations: string, rules: string) => {
        const xml = `<?xml version="1.0" encoding="UTF-8"?>
          <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
            identifier="math-constant-round-to" title="Math Constant Round To">
            ${declarations}
            <qti-template-processing>${rules}</qti-template-processing>
            <qti-item-body><p>Test</p></qti-item-body>
          </qti-assessment-item>`;
        return initializeState(parser.parseFromString(xml, 'text/xml')).variables;
      };
      const float = (identifier: string) =>
        `<qti-template-declaration identifier="${identifier}" cardinality="single" base-type="float"/>`;
      const integer = (identifier: string) =>
        `<qti-template-declaration identifier="${identifier}" cardinality="single" base-type="integer"/>`;
      const set = (identifier: string, expression: string) =>
        `<qti-set-template-value identifier="${identifier}">${expression}</qti-set-template-value>`;

      // QTI 3 Information Model §2.11.1.7
      test('qti-math-constant gives pi and e', () => {
        const variables = run(
          float('PI') + float('E'),
          set('PI', '<qti-math-constant name="pi"/>') + set('E', '<qti-math-constant name="e"/>')
        );
        expect(variables.PI).toBe(Math.PI);
        expect(variables.E).toBe(Math.E);
      });

      test('qti-math-constant with an unknown name throws', () => {
        expect(() => run(float('X'), set('X', '<qti-math-constant name="tau"/>')))
          .toThrow('<qti-math-constant> unsupported name: tau');
        expect(() => run(float('X'), set('X', '<qti-math-constant name="constructor"/>')))
          .toThrow('<qti-math-constant> unsupported name: constructor');
      });

      // The pattern of the 1EdTech Example04-feedbackBlock-templateBlock item
      test('rounds a value computed from pi to significant figures', () => {
        const variables = run(
          float('RAD') + float('ROUNDED'),
          set('RAD', `<qti-divide>
              <qti-math-constant name="pi"/>
              <qti-base-value base-type="integer">180</qti-base-value>
            </qti-divide>`) +
          set('ROUNDED', `<qti-round-to rounding-mode="significantFigures" figures="5">
              <qti-variable identifier="RAD"/>
            </qti-round-to>`)
        );
        expect(variables.ROUNDED).toBe(0.017453);
      });

      // The pattern of the 1EdTech mc_calc5 item: a template constraint keeps
      // gcd(A, B) at 1, and of B's choices only 5 shares no factor with 6
      test('qti-gcd in a template constraint', () => {
        const variables = run(
          integer('A') + integer('B'),
          set('A', '<qti-base-value base-type="integer">6</qti-base-value>') +
          set('B', `<qti-random><qti-multiple>
              <qti-base-value base-type="integer">2</qti-base-value>
              <qti-base-value base-type="integer">3</qti-base-value>
              <qti-base-value base-type="integer">4</qti-base-value>
              <qti-base-value base-type="integer">5</qti-base-value>
            </qti-multiple></qti-random>`) +
          `<qti-template-constraint>
            <qti-equal>
              <qti-gcd><qti-variable identifier="A"/><qti-variable identifier="B"/></qti-gcd>
              <qti-base-value base-type="integer">1</qti-base-value>
            </qti-equal>
          </qti-template-constraint>`
        );
        expect(variables.B).toBe(5);
      });
    });

    test('evaluates nested mathematical operators', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="nested-math" title="Nested Math">
          <qti-template-declaration identifier="RESULT" cardinality="single" base-type="integer"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RESULT">
              <qti-sum>
                <qti-product>
                  <qti-base-value base-type="integer">2</qti-base-value>
                  <qti-base-value base-type="integer">3</qti-base-value>
                </qti-product>
                <qti-subtract>
                  <qti-base-value base-type="integer">10</qti-base-value>
                  <qti-base-value base-type="integer">5</qti-base-value>
                </qti-subtract>
              </qti-sum>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESULT).toBe(11); // (2 * 3) + (10 - 5)
    });
  });

  describe('Logical and Comparison Operators', () => {
    test('evaluates qti-match operator with true result', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="match-true" title="Match True">
          <qti-template-declaration identifier="RESULT" cardinality="single" base-type="boolean"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RESULT">
              <qti-match>
                <qti-base-value base-type="integer">5</qti-base-value>
                <qti-base-value base-type="integer">5</qti-base-value>
              </qti-match>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESULT).toBe(true);
    });

    test('evaluates qti-match operator with false result', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="match-false" title="Match False">
          <qti-template-declaration identifier="RESULT" cardinality="single" base-type="boolean"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RESULT">
              <qti-match>
                <qti-base-value base-type="integer">5</qti-base-value>
                <qti-base-value base-type="integer">10</qti-base-value>
              </qti-match>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESULT).toBe(false);
    });

    test('evaluates qti-equal operator for floats', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="equal-floats" title="Equal Floats">
          <qti-template-declaration identifier="RESULT" cardinality="single" base-type="boolean"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RESULT">
              <qti-equal tolerance-mode="exact">
                <qti-base-value base-type="float">3.14</qti-base-value>
                <qti-base-value base-type="float">3.14</qti-base-value>
              </qti-equal>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESULT).toBe(true);
    });

    test('evaluates qti-lt (less than) operator', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="less-than" title="Less Than">
          <qti-template-declaration identifier="RESULT" cardinality="single" base-type="boolean"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RESULT">
              <qti-lt>
                <qti-base-value base-type="integer">5</qti-base-value>
                <qti-base-value base-type="integer">10</qti-base-value>
              </qti-lt>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESULT).toBe(true);
    });

    test('evaluates qti-gt (greater than) operator', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="greater-than" title="Greater Than">
          <qti-template-declaration identifier="RESULT" cardinality="single" base-type="boolean"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RESULT">
              <qti-gt>
                <qti-base-value base-type="integer">15</qti-base-value>
                <qti-base-value base-type="integer">10</qti-base-value>
              </qti-gt>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESULT).toBe(true);
    });

    test('evaluates qti-lte (less than or equal) operator', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="less-than-equal" title="Less Than Equal">
          <qti-template-declaration identifier="RESULT" cardinality="single" base-type="boolean"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RESULT">
              <qti-lte>
                <qti-base-value base-type="integer">10</qti-base-value>
                <qti-base-value base-type="integer">10</qti-base-value>
              </qti-lte>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESULT).toBe(true);
    });

    test('evaluates qti-gte (greater than or equal) operator', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="greater-than-equal" title="Greater Than Equal">
          <qti-template-declaration identifier="RESULT" cardinality="single" base-type="boolean"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RESULT">
              <qti-gte>
                <qti-base-value base-type="integer">15</qti-base-value>
                <qti-base-value base-type="integer">10</qti-base-value>
              </qti-gte>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESULT).toBe(true);
    });

    test('evaluates qti-and operator', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="and-operator" title="And Operator">
          <qti-template-declaration identifier="RESULT" cardinality="single" base-type="boolean"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RESULT">
              <qti-and>
                <qti-base-value base-type="boolean">true</qti-base-value>
                <qti-base-value base-type="boolean">true</qti-base-value>
                <qti-base-value base-type="boolean">true</qti-base-value>
              </qti-and>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESULT).toBe(true);
    });

    test('evaluates qti-or operator', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="or-operator" title="Or Operator">
          <qti-template-declaration identifier="RESULT" cardinality="single" base-type="boolean"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RESULT">
              <qti-or>
                <qti-base-value base-type="boolean">false</qti-base-value>
                <qti-base-value base-type="boolean">true</qti-base-value>
                <qti-base-value base-type="boolean">false</qti-base-value>
              </qti-or>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESULT).toBe(true);
    });

    test('evaluates qti-not operator', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="not-operator" title="Not Operator">
          <qti-template-declaration identifier="RESULT" cardinality="single" base-type="boolean"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RESULT">
              <qti-not>
                <qti-base-value base-type="boolean">false</qti-base-value>
              </qti-not>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESULT).toBe(true);
    });
  });

  describe('Container Operators', () => {
    test('evaluates qti-index operator on ordered container', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="index-operator" title="Index Operator">
          <qti-template-declaration identifier="LIST" cardinality="ordered" base-type="string"/>
          <qti-template-declaration identifier="RESULT" cardinality="single" base-type="string"/>
          <qti-template-processing>
            <qti-set-template-value identifier="LIST">
              <qti-ordered>
                <qti-base-value base-type="string">first</qti-base-value>
                <qti-base-value base-type="string">second</qti-base-value>
                <qti-base-value base-type="string">third</qti-base-value>
              </qti-ordered>
            </qti-set-template-value>
            <qti-set-template-value identifier="RESULT">
              <qti-index n="2">
                <qti-variable identifier="LIST"/>
              </qti-index>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESULT).toBe('second');
    });

    describe('qti-index n attribute', () => {
      const indexItem = (rules: string) => `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="index-variable" title="Index Variable">
          <qti-template-declaration identifier="LIST" cardinality="ordered" base-type="string"/>
          <qti-template-declaration identifier="I" cardinality="single" base-type="integer"/>
          <qti-template-declaration identifier="RESULT" cardinality="single" base-type="string"/>
          <qti-template-processing>
            <qti-set-template-value identifier="LIST">
              <qti-ordered>
                <qti-base-value base-type="string">first</qti-base-value>
                <qti-base-value base-type="string">second</qti-base-value>
                <qti-base-value base-type="string">third</qti-base-value>
              </qti-ordered>
            </qti-set-template-value>
            ${rules}
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const setIndex = (value: number) => `
        <qti-set-template-value identifier="I">
          <qti-base-value base-type="integer">${value}</qti-base-value>
        </qti-set-template-value>`;

      const indexResult = (container: string, n = 'I') => `
        <qti-set-template-value identifier="RESULT">
          <qti-index n="${n}">${container}</qti-index>
        </qti-set-template-value>`;

      const listResult = indexResult('<qti-variable identifier="LIST"/>');

      const run = (rules: string) => initializeState(parser.parseFromString(indexItem(rules), 'text/xml'));

      test('uses the value of the variable', () => {
        expect(run(setIndex(3) + listResult).variables.RESULT).toBe('third');
      });

      test.each([' 2 ', ' I '])('ignores whitespace padding in %j', (n) => {
        const result = indexResult('<qti-variable identifier="LIST"/>', n);
        expect(run(setIndex(2) + result).variables.RESULT).toBe('second');
      });

      test('returns NULL when the variable is out of range', () => {
        expect(run(setIndex(4) + listResult).variables.RESULT).toBeNull();
        expect(run(setIndex(0) + listResult).variables.RESULT).toBeNull();
      });

      test('returns NULL when the variable is NULL', () => {
        expect(run(listResult).variables.RESULT).toBeNull();
      });

      test('returns NULL when the container is NULL', () => {
        expect(run(setIndex(1) + indexResult('<qti-null/>')).variables.RESULT).toBeNull();
      });
    });

    test('evaluates qti-contains operator', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="contains-operator" title="Contains Operator">
          <qti-template-declaration identifier="LIST" cardinality="multiple" base-type="integer"/>
          <qti-template-declaration identifier="RESULT" cardinality="single" base-type="boolean"/>
          <qti-template-processing>
            <qti-set-template-value identifier="LIST">
              <qti-multiple>
                <qti-base-value base-type="integer">1</qti-base-value>
                <qti-base-value base-type="integer">5</qti-base-value>
                <qti-base-value base-type="integer">10</qti-base-value>
              </qti-multiple>
            </qti-set-template-value>
            <qti-set-template-value identifier="RESULT">
              <qti-contains>
                <qti-variable identifier="LIST"/>
                <qti-multiple>
                  <qti-base-value base-type="integer">5</qti-base-value>
                  <qti-base-value base-type="integer">1</qti-base-value>
                </qti-multiple>
              </qti-contains>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESULT).toBe(true);
    });

    test('evaluates qti-member operator', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="member-operator" title="Member Operator">
          <qti-template-declaration identifier="LIST" cardinality="multiple" base-type="string"/>
          <qti-template-declaration identifier="RESULT" cardinality="single" base-type="boolean"/>
          <qti-template-processing>
            <qti-set-template-value identifier="LIST">
              <qti-multiple>
                <qti-base-value base-type="string">apple</qti-base-value>
                <qti-base-value base-type="string">banana</qti-base-value>
              </qti-multiple>
            </qti-set-template-value>
            <qti-set-template-value identifier="RESULT">
              <qti-member>
                <qti-base-value base-type="string">apple</qti-base-value>
                <qti-variable identifier="LIST"/>
              </qti-member>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESULT).toBe(true);
    });

    test('evaluates qti-ordered-size operator', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="container-size" title="Container Size">
          <qti-template-declaration identifier="LIST" cardinality="ordered" base-type="integer"/>
          <qti-template-declaration identifier="SIZE" cardinality="single" base-type="integer"/>
          <qti-template-processing>
            <qti-set-template-value identifier="LIST">
              <qti-ordered>
                <qti-base-value base-type="integer">1</qti-base-value>
                <qti-base-value base-type="integer">2</qti-base-value>
                <qti-base-value base-type="integer">3</qti-base-value>
                <qti-base-value base-type="integer">4</qti-base-value>
              </qti-ordered>
            </qti-set-template-value>
            <qti-set-template-value identifier="SIZE">
              <qti-container-size>
                <qti-variable identifier="LIST"/>
              </qti-container-size>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.SIZE).toBe(4);
    });

    test('evaluates qti-delete operator', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="delete-operator" title="Delete Operator">
          <qti-template-declaration identifier="LIST" cardinality="multiple" base-type="integer"/>
          <qti-template-declaration identifier="RESULT" cardinality="multiple" base-type="integer"/>
          <qti-template-processing>
            <qti-set-template-value identifier="LIST">
              <qti-multiple>
                <qti-base-value base-type="integer">1</qti-base-value>
                <qti-base-value base-type="integer">2</qti-base-value>
                <qti-base-value base-type="integer">3</qti-base-value>
              </qti-multiple>
            </qti-set-template-value>
            <qti-set-template-value identifier="RESULT">
              <qti-delete>
                <qti-base-value base-type="integer">2</qti-base-value>
                <qti-variable identifier="LIST"/>
              </qti-delete>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESULT).toEqual(expect.arrayContaining([1, 3]));
      expect(state.variables.RESULT).toHaveLength(2);
    });

    test('evaluates qti-repeat operator', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="repeat-operator" title="Repeat Operator">
          <qti-template-declaration identifier="RESULT" cardinality="ordered" base-type="string"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RESULT">
              <qti-repeat number-repeats="3">
                <qti-base-value base-type="string">hello</qti-base-value>
              </qti-repeat>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESULT).toEqual(['hello', 'hello', 'hello']);
    });

    describe('qti-repeat number-repeats attribute', () => {
      const repeatItem = (count: number, numberRepeats: string) => `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="repeat-variable" title="Repeat Variable">
          <qti-template-declaration identifier="COUNT" cardinality="single" base-type="integer"/>
          <qti-template-declaration identifier="RESULT" cardinality="ordered" base-type="string"/>
          <qti-template-processing>
            <qti-set-template-value identifier="COUNT">
              <qti-base-value base-type="integer">${count}</qti-base-value>
            </qti-set-template-value>
            <qti-set-template-value identifier="RESULT">
              <qti-repeat number-repeats="${numberRepeats}">
                <qti-base-value base-type="string">hello</qti-base-value>
              </qti-repeat>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const run = (count: number, numberRepeats = 'COUNT') =>
        initializeState(parser.parseFromString(repeatItem(count, numberRepeats), 'text/xml'));

      test('uses the value of the variable', () => {
        expect(run(2).variables.RESULT).toEqual(['hello', 'hello']);
      });

      test('accepts an integer with a leading +', () => {
        expect(run(1, '+2').variables.RESULT).toEqual(['hello', 'hello']);
      });

      test('returns NULL when the variable is less than 1', () => {
        expect(run(0).variables.RESULT).toBeNull();
      });
    });
  });

  describe('String Operators', () => {
    test('evaluates qti-substring operator', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="substring-operator" title="Substring Operator">
          <qti-template-declaration identifier="RESULT" cardinality="single" base-type="string"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RESULT">
              <qti-substring case-sensitive="true">
                <qti-base-value base-type="string">world</qti-base-value>
                <qti-base-value base-type="string">hello world</qti-base-value>
              </qti-substring>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESULT).toBe(true);
    });

    test('evaluates qti-string-match operator', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="string-match-operator" title="String Match Operator">
          <qti-template-declaration identifier="RESULT" cardinality="single" base-type="boolean"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RESULT">
              <qti-string-match case-sensitive="false">
                <qti-base-value base-type="string">Hello</qti-base-value>
                <qti-base-value base-type="string">hello</qti-base-value>
              </qti-string-match>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESULT).toBe(true);
    });

    test('evaluates qti-pattern-match operator', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="pattern-match-operator" title="Pattern Match Operator">
          <qti-template-declaration identifier="RESULT" cardinality="single" base-type="boolean"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RESULT">
              <qti-pattern-match pattern="[0-9]{3}-[0-9]{4}">
                <qti-base-value base-type="string">123-4567</qti-base-value>
              </qti-pattern-match>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESULT).toBe(true);
    });
  });

  describe('qti-pattern-match', () => {
    const patternMatch = (pattern: string, value: string) => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="pattern-match-whole" title="Pattern Match Whole Value">
          <qti-template-declaration identifier="RESULT" cardinality="single" base-type="boolean"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RESULT">
              <qti-pattern-match pattern="${pattern}">
                <qti-base-value base-type="string">${value}</qti-base-value>
              </qti-pattern-match>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;
      return initializeState(parser.parseFromString(xml, 'text/xml')).variables.RESULT;
    };

    test('matches a value the pattern covers whole', () => {
      expect(patternMatch('[0-9]+', '123')).toBe(true);
    });

    test('does not match a value the pattern matches only in part', () => {
      expect(patternMatch('[0-9]+', 'abc1')).toBe(false);
    });

    test('anchors every alternative', () => {
      expect(patternMatch('yes|no', 'yesterday')).toBe(false);
    });
  });

  describe('Type Conversion Operators', () => {
    test('evaluates qti-integer-to-float operator', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="int-to-float" title="Int to Float">
          <qti-template-declaration identifier="RESULT" cardinality="single" base-type="float"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RESULT">
              <qti-integer-to-float>
                <qti-base-value base-type="integer">42</qti-base-value>
              </qti-integer-to-float>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESULT).toBe(42.0);
      expect(typeof state.variables.RESULT).toBe('number');
    });

    test('evaluates qti-any-n operator', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="any-n-operator" title="Any N Operator">
          <qti-template-declaration identifier="RESULT" cardinality="single" base-type="boolean"/>
          <qti-template-processing>
            <qti-set-template-value identifier="RESULT">
              <qti-any-n min="1" max="2">
                <qti-base-value base-type="boolean">false</qti-base-value>
                <qti-base-value base-type="boolean">true</qti-base-value>
                <qti-base-value base-type="boolean">false</qti-base-value>
              </qti-any-n>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESULT).toBe(true);
    });
  });

  describe('Outcome and Response Variable Initialization', () => {
    test('initializes a record outcome default written as per-field qti-value entries', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="outcome-record-default" title="Outcome Record Default">
          <qti-outcome-declaration identifier="REC" cardinality="record">
            <qti-default-value>
              <qti-value field-identifier="score" base-type="float">1.5</qti-value>
              <qti-value field-identifier="passed" base-type="boolean">true</qti-value>
            </qti-default-value>
          </qti-outcome-declaration>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const state = initializeState(parser.parseFromString(xml, 'text/xml'));

      expect(state.variables.REC).toEqual({ score: 1.5, passed: true });
    });

    test('initializes outcome variables with default values', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="outcome-defaults" title="Outcome Defaults">
          <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
            <qti-default-value>
              <qti-value>0.0</qti-value>
            </qti-default-value>
          </qti-outcome-declaration>
          <qti-outcome-declaration identifier="MAX_SCORE" cardinality="single" base-type="float">
            <qti-default-value>
              <qti-value>100.0</qti-value>
            </qti-default-value>
          </qti-outcome-declaration>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.SCORE).toBe(0.0);
      expect(state.variables.MAX_SCORE).toBe(100.0);
    });

    test('sets correct response during template processing', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="set-correct-response" title="Set Correct Response">
          <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="integer"/>
          <qti-template-declaration identifier="ANSWER" cardinality="single" base-type="integer"/>
          <qti-template-processing>
            <qti-set-template-value identifier="ANSWER">
              <qti-base-value base-type="integer">42</qti-base-value>
            </qti-set-template-value>
            <qti-set-correct-response identifier="RESPONSE">
              <qti-variable identifier="ANSWER"/>
            </qti-set-correct-response>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESPONSE).toBeUndefined(); // Response not set yet
      expect(state.variables.ANSWER).toBe(42);
      // Note: The correct response should be stored somewhere in state for later comparison
      // The exact implementation depends on how the system tracks correct responses
    });

    test('sets default value during template processing', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="set-default-value" title="Set Default Value">
          <qti-outcome-declaration identifier="FEEDBACK_MODE" cardinality="single" base-type="string"/>
          <qti-template-declaration identifier="MODE" cardinality="single" base-type="string"/>
          <qti-template-processing>
            <qti-set-template-value identifier="MODE">
              <qti-random>
                <qti-multiple>
                  <qti-base-value base-type="string">detailed</qti-base-value>
                  <qti-base-value base-type="string">brief</qti-base-value>
                </qti-multiple>
              </qti-random>
            </qti-set-template-value>
            <qti-set-default-value identifier="FEEDBACK_MODE">
              <qti-variable identifier="MODE"/>
            </qti-set-default-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(['detailed', 'brief']).toContain(state.variables.FEEDBACK_MODE);
    });

    test('does not initialize response variables during template processing', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="response-not-initialized" title="Response Not Initialized">
          <qti-response-declaration identifier="RESPONSE1" cardinality="single" base-type="string"/>
          <qti-response-declaration identifier="RESPONSE2" cardinality="multiple" base-type="integer"/>
          <qti-template-processing>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.RESPONSE1).toBeUndefined();
      expect(state.variables.RESPONSE2).toBeUndefined();
    });
  });

  describe('Complex Template Processing Example', () => {
    test('processes complex template from QTI spec example', () => {
      const itemDoc = parser.parseFromString(minimalItemXml, 'text/xml');
      const state = initializeState(itemDoc);

      // Check that variables are initialized
      expect(['men', 'women', 'children']).toContain(state.variables.PEOPLE);
      expect(state.variables.A).toBeGreaterThanOrEqual(2);
      expect(state.variables.A).toBeLessThanOrEqual(4);

      // Check conditional logic based on A value
      if (state.variables.A === 2) {
        expect(state.variables.B).toBeGreaterThanOrEqual(4);
        expect(state.variables.B).toBeLessThanOrEqual(12);
        expect((state.variables.B as number) % 2).toBe(0);
      } else if (state.variables.A === 3) {
        expect([6, 12]).toContain(state.variables.B);
      } else if (state.variables.A === 4) {
        expect([8, 12]).toContain(state.variables.B);
      }

      // Check MIN calculation
      expect(state.variables.MIN).toBe(120 / (state.variables.A as number));
    });
  });

  describe('Record Field Access', () => {
    test('accesses field from record using qti-field-value', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="field-access" title="Field Access">
          <qti-template-declaration identifier="PERSON" cardinality="record"/>
          <qti-template-declaration identifier="NAME" cardinality="single" base-type="string"/>
          <qti-template-processing>
            <qti-set-template-value identifier="PERSON">
              <qti-record>
                <qti-field-value field-identifier="name">
                  <qti-base-value base-type="string">Alice</qti-base-value>
                </qti-field-value>
                <qti-field-value field-identifier="age">
                  <qti-base-value base-type="integer">25</qti-base-value>
                </qti-field-value>
              </qti-record>
            </qti-set-template-value>
            <qti-set-template-value identifier="NAME">
              <qti-field-value field-identifier="name">
                <qti-variable identifier="PERSON"/>
              </qti-field-value>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.NAME).toBe('Alice');
    });
  });

  describe('Special Cases', () => {
    // QTI 3 §2.11.3.8: NULL sub-expressions of qti-multiple are ignored
    test('leaves null values out of containers', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="null-in-container" title="Null in Container">
          <qti-template-declaration identifier="LIST" cardinality="multiple" base-type="integer"/>
          <qti-template-processing>
            <qti-set-template-value identifier="LIST">
              <qti-multiple>
                <qti-base-value base-type="integer">1</qti-base-value>
                <qti-null/>
                <qti-base-value base-type="integer">3</qti-base-value>
              </qti-multiple>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.LIST).toEqual([1, 3]);
    });

    // QTI 3 §2.11.3.9: a qti-ordered with no sub-expressions is NULL
    test('gives NULL for an empty ordered container', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="empty-ordered" title="Empty Ordered">
          <qti-template-declaration identifier="LIST" cardinality="ordered" base-type="string"/>
          <qti-template-processing>
            <qti-set-template-value identifier="LIST">
              <qti-ordered></qti-ordered>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.LIST).toBeNull();
    });

    test('handles template variable with math-variable attribute', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="math-variable" title="Math Variable">
          <qti-template-declaration identifier="X" cardinality="single" base-type="float" math-variable="true"/>
          <qti-template-processing>
            <qti-set-template-value identifier="X">
              <qti-base-value base-type="float">2.5</qti-base-value>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.X).toBe(2.5);
    });

    test('handles template variable with param-variable attribute', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="param-variable" title="Param Variable">
          <qti-template-declaration identifier="PARAM1" cardinality="single" base-type="string" param-variable="true"/>
          <qti-template-processing>
            <qti-set-template-value identifier="PARAM1">
              <qti-base-value base-type="string">default-value</qti-base-value>
            </qti-set-template-value>
          </qti-template-processing>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.variables.PARAM1).toBe('default-value');
    });
  });

  describe('Standard Outcome Extraction', () => {
    test('returns null score when SCORE exists but MAXSCORE cannot be derived', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="score-test" title="Score Test">
          <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
            <qti-default-value>
              <qti-value>0.0</qti-value>
            </qti-default-value>
          </qti-outcome-declaration>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      // With xAPI score format, score is null if MAXSCORE cannot be determined
      expect(state.score).toBe(null);
      expect(state.variables.SCORE).toBe(0.0);
    });

    test('extracts MAXSCORE from outcome declaration when present', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="maxscore-test" title="MaxScore Test">
          <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
            <qti-default-value>
              <qti-value>0.0</qti-value>
            </qti-default-value>
          </qti-outcome-declaration>
          <qti-outcome-declaration identifier="MAXSCORE" cardinality="single" base-type="float">
            <qti-default-value>
              <qti-value>10.0</qti-value>
            </qti-default-value>
          </qti-outcome-declaration>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.score?.raw).toBe(0.0);
      expect(state.score?.max).toBe(10.0);
    });

    test('derives maxScore from mapping upper-bound when MAXSCORE not declared', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="mapping-test" title="Mapping Test">
          <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
            <qti-mapping default-value="0" upper-bound="5">
              <qti-map-entry map-key="A" mapped-value="6"/>
              <qti-map-entry map-key="B" mapped-value="2"/>
            </qti-mapping>
          </qti-response-declaration>
          <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
            <qti-default-value>
              <qti-value>0.0</qti-value>
            </qti-default-value>
          </qti-outcome-declaration>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.score?.raw).toBe(0.0);
      expect(state.score?.max).toBe(5);
    });

    test('returns null score when neither MAXSCORE nor upper-bound exists', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="no-max-test" title="No Max Test">
          <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
            <qti-default-value>
              <qti-value>0.0</qti-value>
            </qti-default-value>
          </qti-outcome-declaration>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      // With new xAPI score format, score is null if either raw or max cannot be determined
      expect(state.score).toBe(null);
    });

    test('returns null score for non-scored items (no SCORE declaration)', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="survey-test" title="Survey Test">
          <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string"/>
          <qti-item-body><p>Survey question</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.score).toBe(null);
    });

    test('handles SCORE with non-zero default value', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="nonzero-score-test" title="Non-Zero Score Test">
          <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
            <qti-default-value>
              <qti-value>5.0</qti-value>
            </qti-default-value>
          </qti-outcome-declaration>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      // With new xAPI score format, score is null if max cannot be determined
      expect(state.score).toBe(null);
      expect(state.variables.SCORE).toBe(5.0);
    });

    test('handles invalid upper-bound value gracefully', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="invalid-bound-test" title="Invalid Bound Test">
          <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
            <qti-mapping default-value="0" upper-bound="invalid">
              <qti-map-entry map-key="A" mapped-value="1"/>
            </qti-mapping>
          </qti-response-declaration>
          <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
            <qti-default-value>
              <qti-value>0.0</qti-value>
            </qti-default-value>
          </qti-outcome-declaration>
          <qti-item-body><p>Test</p></qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      // With improved deriveMaxScore, invalid upper-bound falls back to sum of map-entries
      expect(state.score?.raw).toBe(0.0);
      expect(state.score?.max).toBe(1);
    });

    test('derives maxScore of 1 for match_correct template', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
          identifier="match-correct-test" title="Match Correct Test">
          <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
            <qti-correct-response>
              <qti-value>ChoiceA</qti-value>
            </qti-correct-response>
          </qti-response-declaration>
          <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
            <qti-default-value>
              <qti-value>0</qti-value>
            </qti-default-value>
          </qti-outcome-declaration>
          <qti-item-body><p>Test</p></qti-item-body>
          <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct.xml"/>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.score?.raw).toBe(0);
      expect(state.score?.max).toBe(1);
    });
  });

  describe('Shuffle Order Generation', () => {
    test('generates shuffle order for choice interaction with shuffle="true"', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="shuffle-test">
          <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier"/>
          <qti-item-body>
            <qti-choice-interaction response-identifier="RESPONSE" shuffle="true" max-choices="1">
              <qti-simple-choice identifier="A">Choice A</qti-simple-choice>
              <qti-simple-choice identifier="B">Choice B</qti-simple-choice>
              <qti-simple-choice identifier="C">Choice C</qti-simple-choice>
            </qti-choice-interaction>
          </qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.shuffleOrders).toBeDefined();
      expect(state.shuffleOrders?.RESPONSE).toBeDefined();
      expect(state.shuffleOrders?.RESPONSE).toHaveLength(3);
      expect(state.shuffleOrders?.RESPONSE).toContain('A');
      expect(state.shuffleOrders?.RESPONSE).toContain('B');
      expect(state.shuffleOrders?.RESPONSE).toContain('C');
    });

    test('does not generate shuffle order when shuffle="false"', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="no-shuffle-test">
          <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier"/>
          <qti-item-body>
            <qti-choice-interaction response-identifier="RESPONSE" shuffle="false" max-choices="1">
              <qti-simple-choice identifier="A">Choice A</qti-simple-choice>
              <qti-simple-choice identifier="B">Choice B</qti-simple-choice>
            </qti-choice-interaction>
          </qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.shuffleOrders).toBeUndefined();
    });

    test('does not generate shuffle order when shuffle attribute is missing', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="no-shuffle-attr-test">
          <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier"/>
          <qti-item-body>
            <qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
              <qti-simple-choice identifier="A">Choice A</qti-simple-choice>
              <qti-simple-choice identifier="B">Choice B</qti-simple-choice>
            </qti-choice-interaction>
          </qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.shuffleOrders).toBeUndefined();
    });

    test('respects fixed="true" on choices', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="fixed-test">
          <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier"/>
          <qti-item-body>
            <qti-choice-interaction response-identifier="RESPONSE" shuffle="true" max-choices="1">
              <qti-simple-choice identifier="A" fixed="true">Choice A (fixed)</qti-simple-choice>
              <qti-simple-choice identifier="B">Choice B</qti-simple-choice>
              <qti-simple-choice identifier="C">Choice C</qti-simple-choice>
              <qti-simple-choice identifier="D" fixed="true">Choice D (fixed)</qti-simple-choice>
            </qti-choice-interaction>
          </qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.shuffleOrders?.RESPONSE).toBeDefined();
      expect(state.shuffleOrders?.RESPONSE).toHaveLength(4);
      // Fixed items should remain in their original positions
      expect(state.shuffleOrders?.RESPONSE?.[0]).toBe('A');
      expect(state.shuffleOrders?.RESPONSE?.[3]).toBe('D');
    });

    test('generates separate orders for match interaction sets', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="match-test">
          <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="directedPair"/>
          <qti-item-body>
            <qti-match-interaction response-identifier="RESPONSE" shuffle="true">
              <qti-simple-match-set>
                <qti-simple-associable-choice identifier="S1" match-max="1">Source 1</qti-simple-associable-choice>
                <qti-simple-associable-choice identifier="S2" match-max="1">Source 2</qti-simple-associable-choice>
              </qti-simple-match-set>
              <qti-simple-match-set>
                <qti-simple-associable-choice identifier="T1" match-max="1">Target 1</qti-simple-associable-choice>
                <qti-simple-associable-choice identifier="T2" match-max="1">Target 2</qti-simple-associable-choice>
              </qti-simple-match-set>
            </qti-match-interaction>
          </qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.shuffleOrders).toBeDefined();
      expect(state.shuffleOrders?.RESPONSE_0).toBeDefined();
      expect(state.shuffleOrders?.RESPONSE_0).toHaveLength(2);
      expect(state.shuffleOrders?.RESPONSE_0).toContain('S1');
      expect(state.shuffleOrders?.RESPONSE_0).toContain('S2');

      expect(state.shuffleOrders?.RESPONSE_1).toBeDefined();
      expect(state.shuffleOrders?.RESPONSE_1).toHaveLength(2);
      expect(state.shuffleOrders?.RESPONSE_1).toContain('T1');
      expect(state.shuffleOrders?.RESPONSE_1).toContain('T2');
    });

    test('generates shuffle order for inline-choice interaction', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="inline-choice-test">
          <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier"/>
          <qti-item-body>
            <p>Select the correct answer:
              <qti-inline-choice-interaction response-identifier="RESPONSE" shuffle="true">
                <qti-inline-choice identifier="A">Option A</qti-inline-choice>
                <qti-inline-choice identifier="B">Option B</qti-inline-choice>
                <qti-inline-choice identifier="C">Option C</qti-inline-choice>
              </qti-inline-choice-interaction>
            </p>
          </qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.shuffleOrders?.RESPONSE).toBeDefined();
      expect(state.shuffleOrders?.RESPONSE).toHaveLength(3);
      expect(state.shuffleOrders?.RESPONSE).toContain('A');
      expect(state.shuffleOrders?.RESPONSE).toContain('B');
      expect(state.shuffleOrders?.RESPONSE).toContain('C');
    });

    test('generates shuffle order for order interaction with shuffle="true"', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="order-shuffle-test">
          <qti-response-declaration identifier="RESPONSE" cardinality="ordered" base-type="identifier"/>
          <qti-item-body>
            <qti-order-interaction response-identifier="RESPONSE" shuffle="true">
              <qti-simple-choice identifier="A">Choice A</qti-simple-choice>
              <qti-simple-choice identifier="B">Choice B</qti-simple-choice>
              <qti-simple-choice identifier="C">Choice C</qti-simple-choice>
            </qti-order-interaction>
          </qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.shuffleOrders?.RESPONSE).toHaveLength(3);
      expect(state.shuffleOrders?.RESPONSE).toEqual(expect.arrayContaining(['A', 'B', 'C']));
    });

    test('respects fixed="true" on order interaction choices', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="order-fixed-test">
          <qti-response-declaration identifier="RESPONSE" cardinality="ordered" base-type="identifier"/>
          <qti-item-body>
            <qti-order-interaction response-identifier="RESPONSE" shuffle="true">
              <qti-simple-choice identifier="A" fixed="true">Choice A</qti-simple-choice>
              <qti-simple-choice identifier="B">Choice B</qti-simple-choice>
              <qti-simple-choice identifier="C">Choice C</qti-simple-choice>
              <qti-simple-choice identifier="D" fixed="true">Choice D</qti-simple-choice>
            </qti-order-interaction>
          </qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.shuffleOrders?.RESPONSE).toHaveLength(4);
      expect(state.shuffleOrders?.RESPONSE?.[0]).toBe('A');
      expect(state.shuffleOrders?.RESPONSE?.[3]).toBe('D');
    });

    test('does not generate shuffle order for order interaction without a shuffle attribute', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="order-no-shuffle-test">
          <qti-response-declaration identifier="RESPONSE" cardinality="ordered" base-type="identifier"/>
          <qti-item-body>
            <qti-order-interaction response-identifier="RESPONSE">
              <qti-simple-choice identifier="A">Choice A</qti-simple-choice>
              <qti-simple-choice identifier="B">Choice B</qti-simple-choice>
              <qti-simple-choice identifier="C">Choice C</qti-simple-choice>
            </qti-order-interaction>
          </qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.shuffleOrders).toBeUndefined();
    });

    test('generates shuffle order for gap-match interaction', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="gap-match-test">
          <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="directedPair"/>
          <qti-item-body>
            <qti-gap-match-interaction response-identifier="RESPONSE" shuffle="true">
              <qti-gap-text identifier="W1" match-max="1">Word1</qti-gap-text>
              <qti-gap-text identifier="W2" match-max="1">Word2</qti-gap-text>
              <qti-gap-text identifier="W3" match-max="1">Word3</qti-gap-text>
              <p>Fill the <qti-gap identifier="G1"/> with <qti-gap identifier="G2"/></p>
            </qti-gap-match-interaction>
          </qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      expect(state.shuffleOrders?.RESPONSE).toBeDefined();
      expect(state.shuffleOrders?.RESPONSE).toHaveLength(3);
      expect(state.shuffleOrders?.RESPONSE).toContain('W1');
      expect(state.shuffleOrders?.RESPONSE).toContain('W2');
      expect(state.shuffleOrders?.RESPONSE).toContain('W3');
    });

    test('keeps a fixed gap choice at its document position when text and image choices are interleaved', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="gap-match-fixed-img">
          <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="directedPair"/>
          <qti-item-body>
            <qti-gap-match-interaction response-identifier="RESPONSE" shuffle="true">
              <qti-gap-text identifier="T1" match-max="1">Word1</qti-gap-text>
              <qti-gap-img identifier="I1" match-max="1" fixed="true"><img src="a.png" alt="A"/></qti-gap-img>
              <qti-gap-text identifier="T2" match-max="1">Word2</qti-gap-text>
              <qti-gap-img identifier="I2" match-max="1"><img src="b.png" alt="B"/></qti-gap-img>
              <p>Fill the <qti-gap identifier="G1"/></p>
            </qti-gap-match-interaction>
          </qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      const order = state.shuffleOrders?.RESPONSE;
      expect(order).toHaveLength(4);
      expect(order).toEqual(expect.arrayContaining(['T1', 'T2', 'I1', 'I2']));
      expect(order?.[1]).toBe('I1');
    });

    test('keeps a fixed gap text at its document position when it follows an image', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="gap-match-fixed-text">
          <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="directedPair"/>
          <qti-item-body>
            <qti-gap-match-interaction response-identifier="RESPONSE" shuffle="true">
              <qti-gap-img identifier="I1" match-max="1"><img src="a.png" alt="A"/></qti-gap-img>
              <qti-gap-text identifier="T1" match-max="1" fixed="true">Word1</qti-gap-text>
              <qti-gap-img identifier="I2" match-max="1"><img src="b.png" alt="B"/></qti-gap-img>
              <qti-gap-text identifier="T2" match-max="1">Word2</qti-gap-text>
              <p>Fill the <qti-gap identifier="G1"/></p>
            </qti-gap-match-interaction>
          </qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      const order = state.shuffleOrders?.RESPONSE;
      expect(order).toHaveLength(4);
      expect(order?.[1]).toBe('T1');
    });

    test('handles multiple interactions with different shuffle settings', () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
        <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="multi-test">
          <qti-response-declaration identifier="R1" cardinality="single" base-type="identifier"/>
          <qti-response-declaration identifier="R2" cardinality="single" base-type="identifier"/>
          <qti-item-body>
            <qti-choice-interaction response-identifier="R1" shuffle="true" max-choices="1">
              <qti-simple-choice identifier="A">A</qti-simple-choice>
              <qti-simple-choice identifier="B">B</qti-simple-choice>
            </qti-choice-interaction>
            <qti-choice-interaction response-identifier="R2" shuffle="false" max-choices="1">
              <qti-simple-choice identifier="C">C</qti-simple-choice>
              <qti-simple-choice identifier="D">D</qti-simple-choice>
            </qti-choice-interaction>
          </qti-item-body>
        </qti-assessment-item>`;

      const itemDoc = parser.parseFromString(xml, 'text/xml');
      const state = initializeState(itemDoc);

      // Only R1 should have a shuffle order
      expect(state.shuffleOrders?.R1).toBeDefined();
      expect(state.shuffleOrders?.R1).toHaveLength(2);
      expect(state.shuffleOrders?.R2).toBeUndefined();
    });
  });
});

describe('initializeState template constraint retries', () => {
  // X is 1 or 2 at random; a run that picks 1 sets OUT's default, then fails
  // the constraint, so only runs that pick 2 succeed and OUT keeps no default
  // (a numeric outcome without one starts at 0)
  const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="retry" title="Retry">
  <qti-outcome-declaration identifier="OUT" cardinality="single" base-type="integer"/>
  <qti-template-declaration identifier="X" cardinality="single" base-type="integer"/>
  <qti-template-processing>
    <qti-set-template-value identifier="X"><qti-random-integer min="1" max="2"/></qti-set-template-value>
    <qti-template-condition>
      <qti-template-if>
        <qti-match><qti-variable identifier="X"/><qti-base-value base-type="integer">1</qti-base-value></qti-match>
        <qti-set-default-value identifier="OUT"><qti-base-value base-type="integer">7</qti-base-value></qti-set-default-value>
      </qti-template-if>
    </qti-template-condition>
    <qti-template-constraint>
      <qti-match><qti-variable identifier="X"/><qti-base-value base-type="integer">2</qti-base-value></qti-match>
    </qti-template-constraint>
  </qti-template-processing>
  <qti-item-body><p>Item</p></qti-item-body>
</qti-assessment-item>`;

  test('keep nothing a failed run set', () => {
    const itemDoc = new DOMParser().parseFromString(itemXml, 'text/xml');
    for (let run = 0; run < 20; run++) {
      const state = initializeState(itemDoc);
      expect(state.variables.X).toBe(2);
      expect(state.variables.OUT).toBe(0);
      expect(state.defaultValues).toBeUndefined();
    }
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function stateFor(declarations: string, rules: string) {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="exhaust" title="Exhaust">
  ${declarations}
  <qti-template-processing>${rules}</qti-template-processing>
  <qti-item-body><p>Item</p></qti-item-body>
</qti-assessment-item>`;
    return initializeState(new DOMParser().parseFromString(xml, 'text/xml'));
  }

  const declareX = `<qti-template-declaration identifier="X" cardinality="single" base-type="identifier">
    <qti-default-value><qti-value>default</qti-value></qti-default-value>
  </qti-template-declaration>`;
  const declareYZ = `<qti-template-declaration identifier="Y" cardinality="single" base-type="identifier"/>
  <qti-template-declaration identifier="Z" cardinality="single" base-type="identifier"/>`;
  const set = (identifier: string, value: string) =>
    `<qti-set-template-value identifier="${identifier}"><qti-base-value base-type="identifier">${value}</qti-base-value></qti-set-template-value>`;
  const failingConstraint = '<qti-template-constraint><qti-base-value base-type="boolean">false</qti-base-value></qti-template-constraint>';

  test('use declared defaults when iterations run out, and still run later rules', () => {
    const state = stateFor(declareX + declareYZ, set('X', 'set') + failingConstraint + set('Y', 'after'));

    expect(state.variables.X).toBe('default');
    expect(state.variables.Y).toBe('after');
    // A template variable without a declared default stays NULL
    expect(state.variables.Z).toBeUndefined();
  });

  test('drop what the final run set before the constraint (cutie\'s reading; the spec is silent)', () => {
    const state = stateFor(
      `<qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="integer"/>
       <qti-outcome-declaration identifier="OUT" cardinality="single" base-type="integer"/>`,
      `<qti-set-default-value identifier="OUT"><qti-base-value base-type="integer">7</qti-base-value></qti-set-default-value>
       ${failingConstraint}
       <qti-set-correct-response identifier="RESPONSE"><qti-base-value base-type="integer">3</qti-base-value></qti-set-correct-response>`
    );

    expect(state.defaultValues).toBeUndefined();
    expect(state.variables.OUT).toBe(0);
    expect(state.correctResponses).toEqual({ RESPONSE: 3 });
  });

  test('fall back for a nested constraint and continue within its branch', () => {
    // §5.150's prose limits a constraint to qti-template-processing, but its class model (parent TemplateRuleGroup, §6.50) allows template-if/else; cutie accepts it
    const state = stateFor(
      declareX + declareYZ,
      `<qti-template-condition>
        <qti-template-if>
          <qti-base-value base-type="boolean">true</qti-base-value>
          ${set('X', 'set')}
          ${failingConstraint}
          ${set('Z', 'inBranch')}
        </qti-template-if>
      </qti-template-condition>
      ${set('Y', 'after')}`
    );

    expect(state.variables.X).toBe('default');
    expect(state.variables.Z).toBe('inBranch');
    expect(state.variables.Y).toBe('after');
  });

  test('fall back again for a second failing constraint once iterations have run out', () => {
    const state = stateFor(
      declareX + declareYZ,
      set('Y', 'first') + failingConstraint + set('X', 'between') + failingConstraint + set('Z', 'after')
    );

    expect(state.variables.X).toBe('default');
    expect(state.variables.Y).toBeUndefined();
    expect(state.variables.Z).toBe('after');
  });

  test('run template processing 100 times', () => {
    // Each qti-random-integer draws Math.random once, and with no interactions
    // there are no shuffle draws
    const random = vi.spyOn(Math, 'random');
    stateFor(
      '<qti-template-declaration identifier="R" cardinality="single" base-type="integer"/>',
      `<qti-set-template-value identifier="R"><qti-random-integer min="1" max="9"/></qti-set-template-value>${failingConstraint}`
    );

    expect(random).toHaveBeenCalledTimes(100);
  });

  test('complete an item without template processing with its declared defaults', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="no-tp" title="No template processing">
  ${declareX}
  <qti-item-body><p>Item</p></qti-item-body>
</qti-assessment-item>`;
    const state = initializeState(new DOMParser().parseFromString(xml, 'text/xml'));

    expect(state.variables.X).toBe('default');
  });

  test('reset template variables to their declared defaults on each restart', () => {
    // qti-random-integer min=1 max=2 gives 1 + floor(r * 2): R=1 first, then R=2
    const random = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.99);
    const state = stateFor(
      declareX + '<qti-template-declaration identifier="R" cardinality="single" base-type="integer"/>',
      `<qti-set-template-value identifier="R"><qti-random-integer min="1" max="2"/></qti-set-template-value>
      <qti-template-condition>
        <qti-template-if>
          <qti-match><qti-variable identifier="R"/><qti-base-value base-type="integer">1</qti-base-value></qti-match>
          ${set('X', 'set')}
        </qti-template-if>
      </qti-template-condition>
      <qti-template-constraint>
        <qti-match><qti-variable identifier="R"/><qti-base-value base-type="integer">2</qti-base-value></qti-match>
      </qti-template-constraint>`
    );

    expect(state.variables.R).toBe(2);
    expect(state.variables.X).toBe('default');
    expect(random).toHaveBeenCalledTimes(2);
  });
});

describe('initializeState NULL template conditions', () => {
  function stateFor(rules: string) {
    const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="null-condition" title="NULL condition">
  <qti-template-declaration identifier="N" cardinality="single" base-type="integer"/>
  <qti-template-declaration identifier="X" cardinality="single" base-type="identifier">
    <qti-default-value><qti-value>default</qti-value></qti-default-value>
  </qti-template-declaration>
  <qti-template-declaration identifier="Y" cardinality="single" base-type="identifier"/>
  <qti-template-processing>${rules}</qti-template-processing>
  <qti-item-body><p>Item</p></qti-item-body>
</qti-assessment-item>`;
    return initializeState(new DOMParser().parseFromString(itemXml, 'text/xml'));
  }

  // N has no value, so it is NULL, and so is qti-lt of it
  const nullCondition = '<qti-lt><qti-variable identifier="N"/><qti-base-value base-type="integer">1</qti-base-value></qti-lt>';

  test('a NULL qti-template-if condition falls through to qti-template-else', () => {
    const state = stateFor(`
      <qti-template-condition>
        <qti-template-if>
          ${nullCondition}
          <qti-set-template-value identifier="X"><qti-base-value base-type="identifier">if</qti-base-value></qti-set-template-value>
        </qti-template-if>
        <qti-template-else>
          <qti-set-template-value identifier="X"><qti-base-value base-type="identifier">else</qti-base-value></qti-set-template-value>
        </qti-template-else>
      </qti-template-condition>`);

    expect(state.variables.X).toBe('else');
  });

  test('a NULL qti-template-constraint falls back to declared defaults when iterations run out', () => {
    const state = stateFor(`
      <qti-set-template-value identifier="X"><qti-base-value base-type="identifier">set</qti-base-value></qti-set-template-value>
      <qti-template-constraint>${nullCondition}</qti-template-constraint>
      <qti-set-template-value identifier="Y"><qti-base-value base-type="identifier">after</qti-base-value></qti-set-template-value>`);

    // NULL counts as false, so every run fails; X falls back to its default
    // and processing continues after the constraint
    expect(state.variables.X).toBe('default');
    expect(state.variables.Y).toBe('after');
  });
});
