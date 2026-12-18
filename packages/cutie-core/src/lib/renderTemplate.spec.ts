/* spell-checker: ignore mrow MATHML mathcolor xlink */
import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import { describe, expect, test } from 'vitest';
import { beginAttempt, renderPreview } from '../index.js';
import { plainValues, submitValues } from '../testing/plainValues.js';
import { resolveDeliveryOptions } from './deliveryOptions.js';
import { initializeState } from './initializeState.js';
import { buildPreviewDocument, renderTemplate } from './renderTemplate.js';
import { processResponse } from './responseProcessing.js';

/**
 * Normalizes XML string by parsing and re-serializing it.
 * This ensures consistent formatting for comparison.
 */
function normalizeXml(xml: string): string {
  const parser = new DOMParser();
  const serializer = new XMLSerializer();
  const doc = parser.parseFromString(xml, 'text/xml');
  return serializer.serializeToString(doc);
}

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

describe('renderTemplate', () => {
  const parser = new DOMParser();

  describe('1. qti-printed-variable substitution', () => {
    test('returns template with variables substituted and sensitive content removed', async () => {
      const itemDoc = parser.parseFromString(minimalItemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {
          PEOPLE: 'men',
          A: 3,
          B: 6,
          MIN: 40,
        },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      // Expected output preserves the original formatting, with variables substituted literally
      const expectedXml = `<?xml version="1.0" encoding="UTF-8"?>
  <qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation=" http://www.imsglobal.org/xsd/imsqtiasi_v3p0
  https://purl.imsglobal.org/spec/qti/v3p0/schema/xsd/imsqti_asiv3p0p1_v1p0.xsd"
  identifier="template_digging" title="Digging a Hole"
  adaptive="false" time-dependent="false" xml:lang="en" >

    <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="float"/>

    <qti-item-body>
      <p>If it takes 3
      men
      40
      minutes to dig a hole, how long would it take
      6
      men
      to dig a similar hole?</p>
      <p>Answer: <qti-text-entry-interaction response-identifier="RESPONSE" expected-length="8"/> minutes.</p>
    </qti-item-body>

  </qti-assessment-item>
`;

      // Normalize both strings through the same parser/serializer for consistent formatting
      expect(normalizeXml(template)).toBe(normalizeXml(expectedXml));
    });

    test('handles missing variables gracefully by leaving them as empty', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-item-body>
    <p>Value: <qti-printed-variable identifier="MISSING"/></p>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {},
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).toContain('<p>Value: </p>');
    });

    test('substitutes numeric and string variables correctly', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-item-body>
    <p>Number: <qti-printed-variable identifier="NUM"/> Text: <qti-printed-variable identifier="TEXT"/></p>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {
          NUM: 42.5,
          TEXT: 'hello',
        },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).toContain('Number: 42.5 Text: hello');
    });

    describe('infinite floats', () => {
      const printedItem = (declarations: string, processing = '') => parser.parseFromString(`<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  ${declarations}
  <qti-item-body><p>Value: <qti-printed-variable identifier="PRINTED"/></p></qti-item-body>
  ${processing}
</qti-assessment-item>`, 'text/xml');

      test('prints a submitted INF copied to an outcome', async () => {
        const itemDoc = printedItem(
          `<qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="float"/>
          <qti-outcome-declaration identifier="PRINTED" cardinality="single" base-type="float"/>`,
          `<qti-response-processing>
            <qti-set-outcome-value identifier="PRINTED"><qti-variable identifier="RESPONSE"/></qti-set-outcome-value>
          </qti-response-processing>`
        );
        const state = processResponse(itemDoc, { RESPONSE: 'INF' }, initializeState(itemDoc));
        expect(await renderTemplate(itemDoc, state)).toContain('<p>Value: INF</p>');
      });

      test('prints an authored INF', async () => {
        const itemDoc = printedItem(
          `<qti-outcome-declaration identifier="PRINTED" cardinality="single" base-type="float">
            <qti-default-value><qti-value>-INF</qti-value></qti-default-value>
          </qti-outcome-declaration>`
        );
        expect(await renderTemplate(itemDoc, initializeState(itemDoc))).toContain('<p>Value: -INF</p>');
      });

      test('prints a container with an INF member', async () => {
        const itemDoc = printedItem(
          `<qti-outcome-declaration identifier="PRINTED" cardinality="ordered" base-type="float">
            <qti-default-value><qti-value>1.5</qti-value><qti-value>INF</qti-value></qti-default-value>
          </qti-outcome-declaration>`
        );
        expect(await renderTemplate(itemDoc, initializeState(itemDoc))).toContain('<p>Value: 1.5,INF</p>');
      });
    });
  });

  describe('2. qti-template-block conditional visibility', () => {
    test('shows a template-block when its template variable matches its identifier', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-template-declaration identifier="SHOW_SECTION" cardinality="single" base-type="identifier"/>
  <qti-item-body>
    <qti-template-block template-identifier="SHOW_SECTION" identifier="section1" show-hide="show">
      <p>This is section 1</p>
    </qti-template-block>
    <qti-template-block template-identifier="SHOW_SECTION" identifier="section2" show-hide="show">
      <p>This is section 2</p>
    </qti-template-block>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {
          SHOW_SECTION: 'section1',
        },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).toContain('This is section 1');
      expect(template).not.toContain('This is section 2');
    });

    test('hides a template-block when show-hide is "hide" and its template variable matches', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-template-declaration identifier="HIDE_SECTION" cardinality="single" base-type="identifier"/>
  <qti-item-body>
    <qti-template-block template-identifier="HIDE_SECTION" identifier="secret" show-hide="hide">
      <p>This should be hidden</p>
    </qti-template-block>
    <p>This should be visible</p>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {
          HIDE_SECTION: 'secret',
        },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).not.toContain('This should be hidden');
      expect(template).toContain('This should be visible');
    });

    test('shows the template-blocks whose identifiers a multiple cardinality variable contains', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-template-declaration identifier="VISIBLE_SECTIONS" cardinality="multiple" base-type="identifier"/>
  <qti-item-body>
    <qti-template-block template-identifier="VISIBLE_SECTIONS" identifier="intro" show-hide="show">
      <p>Introduction</p>
    </qti-template-block>
    <qti-template-block template-identifier="VISIBLE_SECTIONS" identifier="details" show-hide="show">
      <p>Details</p>
    </qti-template-block>
    <qti-template-block template-identifier="VISIBLE_SECTIONS" identifier="conclusion" show-hide="show">
      <p>Conclusion</p>
    </qti-template-block>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {
          VISIBLE_SECTIONS: ['intro', 'conclusion'],
        },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).toContain('Introduction');
      expect(template).not.toContain('Details');
      expect(template).toContain('Conclusion');
    });
  });

  describe('2b. shown template content is unwrapped', () => {
    test('replaces a template-block with its qti-content-body content, and a template-inline with its children', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-template-declaration identifier="V" cardinality="single" base-type="identifier"/>
  <qti-item-body>
    <qti-template-block template-identifier="V" identifier="shown">
      <qti-content-body><p>Block content</p></qti-content-body>
    </qti-template-block>
    <p>Before <qti-template-inline template-identifier="V" identifier="shown"><b>inline</b></qti-template-inline> after</p>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: { V: 'shown' },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).not.toContain('qti-template-');
      expect(template).not.toContain('qti-content-body');
      expect(template).toContain('<p>Block content</p>');
      expect(template).toContain('Before <b>inline</b> after');
    });
  });

  describe('3. qti-template-inline conditional visibility', () => {
    test('shows a template-inline when its template variable matches its identifier', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-template-declaration identifier="WORD_CHOICE" cardinality="single" base-type="identifier"/>
  <qti-item-body>
    <p>The answer is <qti-template-inline template-identifier="WORD_CHOICE" identifier="correct" show-hide="show">definitely correct</qti-template-inline><qti-template-inline template-identifier="WORD_CHOICE" identifier="incorrect" show-hide="show">unfortunately incorrect</qti-template-inline>.</p>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {
          WORD_CHOICE: 'correct',
        },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).toContain('definitely correct');
      expect(template).not.toContain('unfortunately incorrect');
    });

    test('hides a template-inline when show-hide is "hide" and its template variable matches', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-template-declaration identifier="HIDE_WORD" cardinality="single" base-type="identifier"/>
  <qti-item-body>
    <p>The <qti-template-inline template-identifier="HIDE_WORD" identifier="secret" show-hide="hide">SECRET</qti-template-inline> word is hidden.</p>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {
          HIDE_WORD: 'secret',
        },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).not.toContain('SECRET');
      expect(template).toContain('word is hidden');
    });
  });

  describe('3b. Show-hide / template-identifier on choice elements', () => {
    test('show-hide defaults to "show"', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier"/>
  <qti-template-declaration identifier="VARIANT" cardinality="single" base-type="identifier"/>
  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
      <qti-simple-choice identifier="A" template-identifier="VARIANT">Choice A</qti-simple-choice>
      <qti-simple-choice identifier="B" template-identifier="VARIANT">Choice B</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: { VARIANT: 'B' },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).not.toContain('Choice A');
      expect(template).toContain('Choice B');
    });

    test('qti-simple-choice with show-hide="show" hides non-matching choice', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier"/>
  <qti-template-declaration identifier="VARIANT" cardinality="single" base-type="identifier"/>
  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
      <qti-simple-choice identifier="A" template-identifier="VARIANT" show-hide="show">Choice A</qti-simple-choice>
      <qti-simple-choice identifier="B" template-identifier="VARIANT" show-hide="show">Choice B</qti-simple-choice>
      <qti-simple-choice identifier="C">Choice C</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        // A value in another variable is not the template variable's
        variables: { VARIANT: 'A', FEEDBACK: 'B' },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).toContain('Choice A');
      expect(template).not.toContain('Choice B');
      expect(template).toContain('Choice C');
    });

    test('qti-inline-choice with show-hide="hide" removes matching choice', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier"/>
  <qti-item-body>
    <p>Select:
      <qti-inline-choice-interaction response-identifier="RESPONSE">
        <qti-inline-choice identifier="X" template-identifier="HIDE_OPT" show-hide="hide">Option X</qti-inline-choice>
        <qti-inline-choice identifier="Y">Option Y</qti-inline-choice>
      </qti-inline-choice-interaction>
    </p>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: { HIDE_OPT: 'X' },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).not.toContain('Option X');
      expect(template).toContain('Option Y');
    });

    test('qti-simple-associable-choice with show-hide="show"', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="directedPair"/>
  <qti-item-body>
    <qti-match-interaction response-identifier="RESPONSE">
      <qti-simple-match-set>
        <qti-simple-associable-choice identifier="S1" match-max="1" template-identifier="VARIANT" show-hide="show">Source 1</qti-simple-associable-choice>
        <qti-simple-associable-choice identifier="S2" match-max="1" template-identifier="VARIANT" show-hide="show">Source 2</qti-simple-associable-choice>
      </qti-simple-match-set>
      <qti-simple-match-set>
        <qti-simple-associable-choice identifier="T1" match-max="1">Target 1</qti-simple-associable-choice>
      </qti-simple-match-set>
    </qti-match-interaction>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: { VARIANT: 'S1' },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).toContain('Source 1');
      expect(template).not.toContain('Source 2');
      expect(template).toContain('Target 1');
    });

    test('qti-gap-text with show-hide="show"', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="directedPair"/>
  <qti-item-body>
    <qti-gap-match-interaction response-identifier="RESPONSE">
      <qti-gap-text identifier="W1" match-max="1" template-identifier="VARIANT" show-hide="show">Word1</qti-gap-text>
      <qti-gap-text identifier="W2" match-max="1" template-identifier="VARIANT" show-hide="show">Word2</qti-gap-text>
      <p>Fill the <qti-gap identifier="G1"/></p>
    </qti-gap-match-interaction>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: { VARIANT: 'W1' },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).toContain('Word1');
      expect(template).not.toContain('Word2');
    });

    test('qti-gap-img with show-hide="show"', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="directedPair"/>
  <qti-item-body>
    <qti-gap-match-interaction response-identifier="RESPONSE">
      <qti-gap-img identifier="I1" match-max="1" template-identifier="VARIANT" show-hide="show"><img src="a.png" alt="A"/></qti-gap-img>
      <qti-gap-img identifier="I2" match-max="1" template-identifier="VARIANT" show-hide="show"><img src="b.png" alt="B"/></qti-gap-img>
      <p>Fill the <qti-gap identifier="G1"/></p>
    </qti-gap-match-interaction>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: { VARIANT: ['I1', 'I2'] },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).toContain('identifier="I1"');
      expect(template).toContain('identifier="I2"');
    });

    test('qti-gap with show-hide="hide"', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="directedPair"/>
  <qti-item-body>
    <qti-gap-match-interaction response-identifier="RESPONSE">
      <qti-gap-text identifier="W1" match-max="1">Word1</qti-gap-text>
      <p>Fill <qti-gap identifier="G1" template-identifier="VARIANT" show-hide="hide"/> and <qti-gap identifier="G2"/></p>
    </qti-gap-match-interaction>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: { VARIANT: 'G1' },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).not.toContain('identifier="G1"');
      expect(template).toContain('identifier="G2"');
    });
  });

  describe('4. Feedback visibility based on outcome variables', () => {
    test('shows feedback-block when outcome variable contains the identifier (show-hide="show")', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-outcome-declaration identifier="FEEDBACK" cardinality="multiple" base-type="identifier"/>
  <qti-item-body>
    <p>Question text here</p>
    <qti-feedback-block identifier="correct" outcome-identifier="FEEDBACK" show-hide="show">
      <p>Excellent work!</p>
    </qti-feedback-block>
    <qti-feedback-block identifier="incorrect" outcome-identifier="FEEDBACK" show-hide="show">
      <p>Try again.</p>
    </qti-feedback-block>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {
          FEEDBACK: ['correct'],
        },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).toContain('Excellent work!');
      expect(template).not.toContain('Try again.');
    });

    test('hides feedback-block when outcome variable contains the identifier (show-hide="hide")', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-outcome-declaration identifier="HINTS" cardinality="multiple" base-type="identifier"/>
  <qti-item-body>
    <p>Question text here</p>
    <qti-feedback-block identifier="hint1" outcome-identifier="HINTS" show-hide="hide">
      <p>This is a hint that should be hidden</p>
    </qti-feedback-block>
    <qti-feedback-block identifier="hint2" outcome-identifier="HINTS" show-hide="show">
      <p>This hint should be shown</p>
    </qti-feedback-block>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {
          HINTS: ['hint1', 'hint2'],
        },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).not.toContain('This is a hint that should be hidden');
      expect(template).toContain('This hint should be shown');
    });

    test('shows feedback-inline when outcome variable matches', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-outcome-declaration identifier="INLINE_FEEDBACK" cardinality="single" base-type="identifier"/>
  <qti-item-body>
    <p>Your answer is <qti-feedback-inline identifier="right" outcome-identifier="INLINE_FEEDBACK" show-hide="show">correct</qti-feedback-inline><qti-feedback-inline identifier="wrong" outcome-identifier="INLINE_FEEDBACK" show-hide="show">incorrect</qti-feedback-inline>!</p>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {
          INLINE_FEEDBACK: 'right',
        },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).toContain('correct');
      expect(template).not.toContain('incorrect');
    });

    test('handles feedback with single cardinality outcome variable', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-outcome-declaration identifier="STATUS" cardinality="single" base-type="identifier"/>
  <qti-item-body>
    <qti-feedback-block identifier="complete" outcome-identifier="STATUS" show-hide="show">
      <p>Task completed</p>
    </qti-feedback-block>
    <qti-feedback-block identifier="pending" outcome-identifier="STATUS" show-hide="show">
      <p>Task pending</p>
    </qti-feedback-block>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {
          STATUS: 'complete',
        },
        completionStatus: 'completed',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).toContain('Task completed');
      expect(template).not.toContain('Task pending');
    });

    test('shows modal-feedback when outcome variable matches (show-hide="show")', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-outcome-declaration identifier="FEEDBACK" cardinality="single" base-type="identifier"/>
  <qti-item-body>
    <p>Question text here</p>
  </qti-item-body>
  <qti-modal-feedback identifier="correct" outcome-identifier="FEEDBACK" show-hide="show">
    <p>Great job!</p>
  </qti-modal-feedback>
  <qti-modal-feedback identifier="incorrect" outcome-identifier="FEEDBACK" show-hide="show">
    <p>Try again.</p>
  </qti-modal-feedback>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {
          FEEDBACK: 'correct',
        },
        completionStatus: 'completed',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).toContain('Great job!');
      expect(template).not.toContain('Try again.');
    });

    test('hides modal-feedback when outcome variable matches (show-hide="hide")', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-outcome-declaration identifier="FEEDBACK" cardinality="multiple" base-type="identifier"/>
  <qti-item-body>
    <p>Question text here</p>
  </qti-item-body>
  <qti-modal-feedback identifier="hint1" outcome-identifier="FEEDBACK" show-hide="hide">
    <p>This modal hint should be hidden</p>
  </qti-modal-feedback>
  <qti-modal-feedback identifier="hint2" outcome-identifier="FEEDBACK" show-hide="show">
    <p>This modal hint should be shown</p>
  </qti-modal-feedback>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {
          FEEDBACK: ['hint1', 'hint2'],
        },
        completionStatus: 'completed',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).not.toContain('This modal hint should be hidden');
      expect(template).toContain('This modal hint should be shown');
    });
  });

  describe('5. Sensitive content removal', () => {
    test('keeps qti-response-declaration for used interactions', async () => {
      const itemDoc = parser.parseFromString(minimalItemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {},
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      // Response declaration should be kept since RESPONSE is used in the body
      expect(template).toContain('qti-response-declaration');
      expect(template).toContain('identifier="RESPONSE"');
    });

    test('removes qti-outcome-declaration elements', async () => {
      const itemDoc = parser.parseFromString(minimalItemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {},
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).not.toContain('qti-outcome-declaration');
    });

    test('removes qti-template-declaration elements', async () => {
      const itemDoc = parser.parseFromString(minimalItemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {},
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).not.toContain('qti-template-declaration');
    });

    test('removes qti-template-processing elements', async () => {
      const itemDoc = parser.parseFromString(minimalItemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {},
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).not.toContain('qti-template-processing');
    });

    test('removes qti-response-processing elements', async () => {
      const itemDoc = parser.parseFromString(minimalItemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {},
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).not.toContain('qti-response-processing');
    });
  });

  describe('6. Response declaration sanitization', () => {
    test('removes qti-correct-response from response declarations', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
    <qti-correct-response>
      <qti-value>ChoiceA</qti-value>
    </qti-correct-response>
  </qti-response-declaration>
  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE">
      <qti-simple-choice identifier="ChoiceA">A</qti-simple-choice>
      <qti-simple-choice identifier="ChoiceB">B</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {},
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).toContain('qti-response-declaration');
      expect(template).not.toContain('qti-correct-response');
      // ChoiceA should appear in the body choices but not in a correct-response element
      expect(template).toContain('identifier="ChoiceA"');
    });

    test('removes qti-mapping from response declarations', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
    <qti-mapping default-value="0">
      <qti-map-entry map-key="ChoiceA" mapped-value="1"/>
      <qti-map-entry map-key="ChoiceB" mapped-value="0.5"/>
    </qti-mapping>
  </qti-response-declaration>
  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE">
      <qti-simple-choice identifier="ChoiceA">A</qti-simple-choice>
      <qti-simple-choice identifier="ChoiceB">B</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {},
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).toContain('qti-response-declaration');
      expect(template).not.toContain('qti-mapping');
      expect(template).not.toContain('qti-map-entry');
    });

    test('removes response declarations not used in the filtered body', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-response-declaration identifier="RESPONSE1" cardinality="single" base-type="identifier"/>
  <qti-response-declaration identifier="RESPONSE2" cardinality="single" base-type="identifier"/>
  <qti-response-declaration identifier="UNUSED" cardinality="single" base-type="string"/>
  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE1">
      <qti-simple-choice identifier="A">A</qti-simple-choice>
    </qti-choice-interaction>
    <qti-choice-interaction response-identifier="RESPONSE2">
      <qti-simple-choice identifier="B">B</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {},
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).toContain('identifier="RESPONSE1"');
      expect(template).toContain('identifier="RESPONSE2"');
      expect(template).not.toContain('identifier="UNUSED"');
    });

    test('removes declarations for interactions inside hidden feedback', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-response-declaration identifier="VISIBLE_RESPONSE" cardinality="single" base-type="identifier"/>
  <qti-response-declaration identifier="HIDDEN_RESPONSE" cardinality="single" base-type="identifier"/>
  <qti-outcome-declaration identifier="STEP" cardinality="single" base-type="identifier"/>
  <qti-item-body>
    <qti-choice-interaction response-identifier="VISIBLE_RESPONSE">
      <qti-simple-choice identifier="A">A</qti-simple-choice>
    </qti-choice-interaction>
    <!-- An adaptive item's next step: interactions may sit in feedback (as in
         the spec's Monty Hall example), never in a qti-template-block -->
    <qti-feedback-block outcome-identifier="STEP" identifier="second" show-hide="show">
      <qti-choice-interaction response-identifier="HIDDEN_RESPONSE">
        <qti-simple-choice identifier="B">B</qti-simple-choice>
      </qti-choice-interaction>
    </qti-feedback-block>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {
          // STEP is not set, so the feedback block is hidden
        },
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).toContain('identifier="VISIBLE_RESPONSE"');
      expect(template).not.toContain('identifier="HIDDEN_RESPONSE"');
    });

    test('injects qti-default-value for single cardinality response with saved value', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier"/>
  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE">
      <qti-simple-choice identifier="ChoiceA">A</qti-simple-choice>
      <qti-simple-choice identifier="ChoiceB">B</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {
          RESPONSE: 'ChoiceB',
        },
        completionStatus: 'incomplete',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).toContain('qti-default-value');
      expect(template).toContain('<qti-value>ChoiceB</qti-value>');
    });

    test('injects qti-default-value for multiple cardinality response with saved values', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier"/>
  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="3">
      <qti-simple-choice identifier="A">A</qti-simple-choice>
      <qti-simple-choice identifier="B">B</qti-simple-choice>
      <qti-simple-choice identifier="C">C</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {
          RESPONSE: ['A', 'C'],
        },
        completionStatus: 'incomplete',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).toContain('qti-default-value');
      expect(template).toContain('<qti-value>A</qti-value>');
      expect(template).toContain('<qti-value>C</qti-value>');
      expect(template).not.toContain('<qti-value>B</qti-value>');
    });

    test('does not inject qti-default-value when response variable is undefined', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier"/>
  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE">
      <qti-simple-choice identifier="A">A</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {},
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).toContain('qti-response-declaration');
      expect(template).not.toContain('qti-default-value');
    });

    test('replaces existing qti-default-value with value from state', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
    <qti-default-value>
      <qti-value>OriginalDefault</qti-value>
    </qti-default-value>
  </qti-response-declaration>
  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE">
      <qti-simple-choice identifier="ChoiceA">A</qti-simple-choice>
      <qti-simple-choice identifier="ChoiceB">B</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {
          RESPONSE: 'ChoiceA',
        },
        completionStatus: 'incomplete',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).toContain('qti-default-value');
      expect(template).toContain('<qti-value>ChoiceA</qti-value>');
      expect(template).not.toContain('OriginalDefault');
    });
  });

  describe('6b. An authored response default', () => {
    const itemDoc = (cardinality: string, templateProcessing = '') => new DOMParser().parseFromString(`
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="default" title="Default">
  <qti-response-declaration identifier="RESPONSE" cardinality="${cardinality}" base-type="string">
    <qti-default-value><qti-value>dog</qti-value></qti-default-value>
  </qti-response-declaration>
  <qti-template-declaration identifier="UNSET" cardinality="single" base-type="string"/>
  ${templateProcessing && `<qti-template-processing>${templateProcessing}</qti-template-processing>`}
  <qti-item-body><qti-extended-text-interaction response-identifier="RESPONSE"/></qti-item-body>
</qti-assessment-item>`.trim(), 'text/xml');

    const render = (cardinality: string, variables: Record<string, unknown>) => {
      const doc = itemDoc(cardinality);
      return renderTemplate(doc, { ...initializeState(doc, resolveDeliveryOptions()), variables });
    };

    test.each(['single', 'multiple'])('is kept while a %s response has no value yet', async (cardinality) => {
      expect(await render(cardinality, {})).toContain('<qti-value>dog</qti-value>');
      expect(await render(cardinality, { RESPONSE: undefined })).toContain('<qti-value>dog</qti-value>');
    });

    test.each([
      ['single', null],
      ['single', ''],
      ['multiple', null],
      ['multiple', []],
    ])('is removed for a blank %s response, %j', async (cardinality, value) => {
      expect(await render(cardinality, { RESPONSE: value })).not.toContain('qti-default-value');
    });

    test.each([
      ['a value', '<qti-base-value base-type="string">cat</qti-base-value>', ['cat']],
      ['NULL', '<qti-variable identifier="UNSET"/>', []],
    ])('is replaced by the one template processing sets: %s', async (_, expression, expected) => {
      const doc = itemDoc('single', `<qti-set-default-value identifier="RESPONSE">${expression}</qti-set-default-value>`);
      const template = await renderTemplate(doc, initializeState(doc, resolveDeliveryOptions()));
      expect([...template.matchAll(/<qti-value>(.*?)<\/qti-value>/g)].map((match) => match[1])).toEqual(expected);
    });
  });

  describe('7. Math variable substitution in MathML', () => {
    const MATHML = 'http://www.w3.org/1998/Math/MathML';

    const mathItem = (declarations: string, math: string) => `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
                     xmlns:m="${MATHML}"
                     identifier="test">
  ${declarations}
  <qti-item-body>
    ${math}
  </qti-item-body>
</qti-assessment-item>`;

    const mathVariable = (identifier: string, value = 'true') =>
      `<qti-template-declaration identifier="${identifier}" cardinality="single" base-type="integer" math-variable="${value}"/>`;

    const render = (itemXml: string, variables: Record<string, unknown>) =>
      renderTemplate(parser.parseFromString(itemXml, 'text/xml'), {
        variables,
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

    test('replaces an mi naming a math variable with an mn holding its value', async () => {
      const template = await render(
        mathItem(
          mathVariable('A') + mathVariable('B'),
          '<m:math><m:mrow><m:mi>A</m:mi><m:mo>+</m:mo><m:mi>x</m:mi><m:mo>=</m:mo><m:mi>B</m:mi></m:mrow></m:math>'
        ),
        { A: 5, B: 12 }
      );

      expect(template).toContain('<m:mn>5</m:mn>');
      expect(template).toContain('<m:mn>12</m:mn>');
      expect(template).toContain('<m:mi>x</m:mi>');
      expect(template).toContain('<m:mo>+</m:mo>');
      expect(template).not.toContain('<m:mi>A</m:mi>');
      expect(template).not.toContain('<m:mi>B</m:mi>');
    });

    test('writes an infinite value as INF', async () => {
      const template = await render(mathItem(mathVariable('A'), '<m:math><m:mi>A</m:mi></m:math>'), { A: Infinity });
      expect(template).toContain('<m:mn>INF</m:mn>');
    });

    test('replaces a ci naming a math variable with a cn holding its value', async () => {
      const template = await render(
        mathItem(mathVariable('A'), '<m:math><m:apply><m:plus/><m:ci>A</m:ci><m:ci>x</m:ci></m:apply></m:math>'),
        { A: 5 }
      );

      expect(template).toContain('<m:cn>5</m:cn>');
      expect(template).toContain('<m:ci>x</m:ci>');
      expect(template).not.toContain('<m:ci>A</m:ci>');
    });

    test('substitutes into MathML in the default namespace', async () => {
      const template = await render(
        mathItem(mathVariable('A'), `<math xmlns="${MATHML}"><mi>A</mi><mo>+</mo><apply><ci>A</ci></apply></math>`),
        { A: 5 }
      );

      expect(template).toContain('<mn>5</mn>');
      expect(template).toContain('<cn>5</cn>');
      expect(template).not.toContain('<mi>A</mi>');
      expect(template).not.toContain('<ci>A</ci>');
      expect(template).not.toContain(':mn');
      expect(template.match(new RegExp(`xmlns="${MATHML}"`, 'g'))).toHaveLength(1);
    });

    test('leaves an mn naming a math variable unchanged', async () => {
      const template = await render(mathItem(mathVariable('A'), '<m:math><m:mn>A</m:mn></m:math>'), { A: 5 });

      expect(template).toContain('<m:mn>A</m:mn>');
      expect(template).not.toContain('5');
    });

    test('does not substitute a template variable that is not a math variable', async () => {
      const template = await render(
        mathItem(
          mathVariable('F', 'false') +
            '<qti-template-declaration identifier="U" cardinality="single" base-type="integer"/>',
          '<m:math><m:mi>F</m:mi><m:mi>U</m:mi></m:math>'
        ),
        { F: 5, U: 6 }
      );

      expect(template).toContain('<m:mi>F</m:mi>');
      expect(template).toContain('<m:mi>U</m:mi>');
    });

    test('accepts math-variable="1"', async () => {
      const template = await render(mathItem(mathVariable('A', '1'), '<m:math><m:mi>A</m:mi></m:math>'), { A: 5 });

      expect(template).toContain('<m:mn>5</m:mn>');
    });

    test('leaves an mi naming a NULL math variable as authored', async () => {
      const template = await render(mathItem(mathVariable('A'), '<m:math><m:mi>A</m:mi></m:math>'), { A: null });

      expect(template).toContain('<m:mi>A</m:mi>');
    });

    test('leaves an mi naming an empty string or empty container math variable as authored', async () => {
      for (const value of ['', []]) {
        const template = await render(mathItem(mathVariable('A'), '<m:math><m:mi>A</m:mi></m:math>'), { A: value });

        expect(template).toContain('<m:mi>A</m:mi>');
        expect(template).not.toContain('<m:mn');
      }
    });

    test('carries the attributes of an mi to its mn', async () => {
      const template = await render(
        mathItem(mathVariable('A'), '<m:math><m:mi mathcolor="red" class="coefficient">A</m:mi></m:math>'),
        { A: 5 }
      );

      expect(template).toContain('<m:mn mathcolor="red" class="coefficient">5</m:mn>');
    });

    test('keeps the prefix declaration of an mi that declares its own prefix', async () => {
      const template = await render(
        mathItem(mathVariable('A'), `<m:math><mm:mi xmlns:mm="${MATHML}">A</mm:mi></m:math>`),
        { A: 5 }
      );
      const errors: string[] = [];
      const parsed = new DOMParser({
        errorHandler: { warning: (e) => errors.push(e), error: (e) => errors.push(e), fatalError: (e) => errors.push(e) },
      }).parseFromString(template, 'text/xml');

      expect(errors).toEqual([]);
      expect(template).toContain(`<mm:mn xmlns:mm="${MATHML}">5</mm:mn>`);
      expect(parsed.getElementsByTagNameNS(MATHML, 'mn')).toHaveLength(1);
    });

    test('keeps namespaced attributes of an mi in their namespace', async () => {
      const xlink = 'http://www.w3.org/1999/xlink';
      const template = await render(
        mathItem(mathVariable('A'), `<m:math xmlns:xlink="${xlink}"><m:mi xlink:href="#a">A</m:mi></m:math>`),
        { A: 5 }
      );
      const number = parser.parseFromString(template, 'text/xml').getElementsByTagNameNS(MATHML, 'mn')[0];

      expect(number?.getAttributeNS(xlink, 'href')).toBe('#a');
    });

    describe('variables that are not template variables', () => {
      const itemXml = `<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" xmlns:m="${MATHML}"
  identifier="test" title="test" adaptive="false" time-dependent="false">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
    <qti-correct-response><qti-value>ChoiceA</qti-value></qti-correct-response>
  </qti-response-declaration>
  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value><qti-value>0</qti-value></qti-default-value>
  </qti-outcome-declaration>
  <qti-outcome-declaration identifier="SECRET" cardinality="single" base-type="string">
    <qti-default-value><qti-value>hidden-outcome</qti-value></qti-default-value>
  </qti-outcome-declaration>
  <qti-item-body>
    <m:math><m:mi>SCORE</m:mi><m:mi>SECRET</m:mi><m:mi>RESPONSE</m:mi></m:math>
    <qti-choice-interaction response-identifier="RESPONSE" max-choices="1">
      <qti-simple-choice identifier="ChoiceA">A</qti-simple-choice>
      <qti-simple-choice identifier="ChoiceB">B</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>
  <qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct.xml"/>
</qti-assessment-item>`;

      const expectNamesKept = (template: string) => {
        expect(template).toContain('<m:mi>SCORE</m:mi>');
        expect(template).toContain('<m:mi>SECRET</m:mi>');
        expect(template).toContain('<m:mi>RESPONSE</m:mi>');
        expect(template).not.toContain('<m:mn>');
        expect(template).not.toContain('hidden-outcome');
      };

      test('does not substitute outcome or response variables into an attempt', async () => {
        const attempt = await beginAttempt(itemXml);
        const submitted = await submitValues({ RESPONSE: 'ChoiceA' }, attempt.state, itemXml);

        expect(plainValues(submitted.state.variables).SCORE).toBe(1);
        expectNamesKept(submitted.template);
      });

      test('does not substitute outcome defaults into a preview', async () => {
        expectNamesKept(await renderPreview(itemXml));
      });
    });
  });

  describe('8. Asset URL resolution', () => {
    test('resolves src attributes when resolver is provided', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-item-body>
    <img src="images/diagram.png" alt="Diagram"/>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(
        itemDoc,
        {
          variables: {},
          completionStatus: 'not_attempted',
          options: resolveDeliveryOptions(),
          triesAllowed: 1,
          triesUsed: 0,
          triesRemaining: 1,
          score: null,
        },
        {
          resolveAssets: async (assets) => assets.map(({ url }) => `/resolved/${url}`),
        }
      );

      expect(template).toContain('src="/resolved/images/diagram.png"');
      expect(template).not.toContain('src="images/diagram.png"');
    });

    test('resolves data attributes when resolver is provided', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-item-body>
    <object data="media/video.mp4" type="video/mp4"/>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(
        itemDoc,
        {
          variables: {},
          completionStatus: 'not_attempted',
          options: resolveDeliveryOptions(),
          triesAllowed: 1,
          triesUsed: 0,
          triesRemaining: 1,
          score: null,
        },
        {
          resolveAssets: async (assets) => assets.map(({ url }) => `/cdn/${url}`),
        }
      );

      expect(template).toContain('data="/cdn/media/video.mp4"');
      expect(template).not.toContain('data="media/video.mp4"');
    });

    test('resolves multiple assets in batch', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-item-body>
    <img src="images/a.png" alt="A"/>
    <img src="images/b.png" alt="B"/>
    <object data="media/c.mp4" type="video/mp4"/>
  </qti-item-body>
</qti-assessment-item>`;

      const receivedUrls: string[] = [];
      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(
        itemDoc,
        {
          variables: {},
          completionStatus: 'not_attempted',
          options: resolveDeliveryOptions(),
          triesAllowed: 1,
          triesUsed: 0,
          triesRemaining: 1,
          score: null,
        },
        {
          resolveAssets: async (assets) => {
            receivedUrls.push(...assets.map(({ url }) => url));
            return assets.map(({ url }) => `/resolved/${url}`);
          },
        }
      );

      // Resolver should receive all unique URLs
      expect(receivedUrls).toContain('images/a.png');
      expect(receivedUrls).toContain('images/b.png');
      expect(receivedUrls).toContain('media/c.mp4');

      // All should be resolved
      expect(template).toContain('src="/resolved/images/a.png"');
      expect(template).toContain('src="/resolved/images/b.png"');
      expect(template).toContain('data="/resolved/media/c.mp4"');
    });

    test('deduplicates URLs when same asset appears multiple times', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-item-body>
    <img src="images/shared.png" alt="First"/>
    <img src="images/shared.png" alt="Second"/>
  </qti-item-body>
</qti-assessment-item>`;

      const receivedUrls: string[] = [];
      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      await renderTemplate(
        itemDoc,
        {
          variables: {},
          completionStatus: 'not_attempted',
          options: resolveDeliveryOptions(),
          triesAllowed: 1,
          triesUsed: 0,
          triesRemaining: 1,
          score: null,
        },
        {
          resolveAssets: async (assets) => {
            receivedUrls.push(...assets.map(({ url }) => url));
            return assets.map(({ url }) => `/resolved/${url}`);
          },
        }
      );

      // Should only receive the URL once due to deduplication
      expect(receivedUrls.filter((u) => u === 'images/shared.png')).toHaveLength(
        1
      );
    });

    test('does not modify template when no resolver is provided', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-item-body>
    <img src="images/diagram.png" alt="Diagram"/>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {},
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).toContain('src="images/diagram.png"');
    });

    test('handles empty document with no assets gracefully', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-item-body>
    <p>No images here</p>
  </qti-item-body>
</qti-assessment-item>`;

      let resolverCalled = false;
      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      await renderTemplate(
        itemDoc,
        {
          variables: {},
          completionStatus: 'not_attempted',
          options: resolveDeliveryOptions(),
          triesAllowed: 1,
          triesUsed: 0,
          triesRemaining: 1,
          score: null,
        },
        {
          resolveAssets: async (assets) => {
            resolverCalled = true;
            return assets.map(({ url }) => url);
          },
        }
      );

      // Resolver should not be called when there are no assets
      expect(resolverCalled).toBe(false);
    });
  });

  describe('9. Rubric block stripping', () => {
    test('removes rubric blocks with non-candidate view', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-item-body>
    <p>Question text</p>
    <qti-rubric-block view="scorer">
      <p>Award 1 mark for each correct point</p>
    </qti-rubric-block>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {},
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).toContain('Question text');
      expect(template).not.toContain('qti-rubric-block');
      expect(template).not.toContain('Award 1 mark');
    });

    test('keeps rubric blocks with candidate view', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-item-body>
    <p>Question text</p>
    <qti-rubric-block view="candidate" use="instructions">
      <p>Read the passage carefully before answering</p>
    </qti-rubric-block>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {},
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).toContain('qti-rubric-block');
      expect(template).toContain('Read the passage carefully');
    });

    test('keeps rubric blocks when candidate is one of multiple views', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-item-body>
    <qti-rubric-block view="candidate scorer">
      <p>Shared rubric</p>
    </qti-rubric-block>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {},
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).toContain('Shared rubric');
    });

    test('removes rubric blocks with author, tutor, and proctor views', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-item-body>
    <p>Question text</p>
    <qti-rubric-block view="author">
      <p>Author notes</p>
    </qti-rubric-block>
    <qti-rubric-block view="tutor">
      <p>Tutor guidance</p>
    </qti-rubric-block>
    <qti-rubric-block view="proctor">
      <p>Proctor instructions</p>
    </qti-rubric-block>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {},
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).not.toContain('Author notes');
      expect(template).not.toContain('Tutor guidance');
      expect(template).not.toContain('Proctor instructions');
    });

    test('removes rubric blocks with no view attribute', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="test">
  <qti-item-body>
    <qti-rubric-block>
      <p>Rubric with no view</p>
    </qti-rubric-block>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {},
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
      });

      expect(template).not.toContain('Rubric with no view');
    });
  });

  describe('10. Preview modal feedback', () => {
    test('keeps namespaced attributes of a modal feedback in their namespace', () => {
      const XML_NS = 'http://www.w3.org/XML/1998/namespace';
      const XMLNS_NS = 'http://www.w3.org/2000/xmlns/';
      const itemXml = `<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0"
    identifier="modal" title="Modal" adaptive="false" time-dependent="false">
  <qti-outcome-declaration identifier="FEEDBACK" cardinality="single" base-type="identifier"/>
  <qti-item-body><p>Question</p></qti-item-body>
  <qti-modal-feedback xmlns:ex="urn:example" xml:lang="fr" ex:note="kept"
      outcome-identifier="FEEDBACK" identifier="DONE" show-hide="show"><ex:x>Well done</ex:x></qti-modal-feedback>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const state = initializeState(itemDoc, resolveDeliveryOptions({ shuffleOverride: 'never' }));
      // Checks the DOM, not renderPreview's string: a plain xml:lang attribute serializes to the same text
      const block = buildPreviewDocument(itemDoc, state, true).getElementsByTagName('qti-feedback-block')[0];

      expect(block?.getAttributeNS(XMLNS_NS, 'ex')).toBe('urn:example');
      expect(block?.getAttributeNS(XML_NS, 'lang')).toBe('fr');
      expect(block?.getAttributeNS('urn:example', 'note')).toBe('kept');
      expect(block?.getAttribute('identifier')).toBe('DONE');
    });
  });

  describe('Shuffle Order Application', () => {
    test('reorders choice elements based on shuffle order', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="shuffle-test">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier"/>
  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" shuffle="true" max-choices="1">
      <qti-prompt>Pick one</qti-prompt>
      <qti-simple-choice identifier="A">Choice A</qti-simple-choice>
      <qti-simple-choice identifier="B">Choice B</qti-simple-choice>
      <qti-simple-choice identifier="C">Choice C</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {},
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
        shuffleOrders: {
          RESPONSE: ['C', 'A', 'B'],
        },
      });

      // Verify the order is C, A, B
      const choiceAIndex = template.indexOf('identifier="A"');
      const choiceBIndex = template.indexOf('identifier="B"');
      const choiceCIndex = template.indexOf('identifier="C"');

      expect(choiceCIndex).toBeLessThan(choiceAIndex);
      expect(choiceAIndex).toBeLessThan(choiceBIndex);
      // The prompt stays ahead of the choices
      expect(template.indexOf('<qti-prompt')).toBeLessThan(choiceCIndex);
    });

    test('preserves element content when reordering', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="content-test">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier"/>
  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" shuffle="true" max-choices="1">
      <qti-simple-choice identifier="A">First choice text</qti-simple-choice>
      <qti-simple-choice identifier="B">Second choice text</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {},
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
        shuffleOrders: {
          RESPONSE: ['B', 'A'],
        },
      });

      // Both texts should still be present
      expect(template).toContain('First choice text');
      expect(template).toContain('Second choice text');

      // B should come before A
      const choiceAIndex = template.indexOf('identifier="A"');
      const choiceBIndex = template.indexOf('identifier="B"');
      expect(choiceBIndex).toBeLessThan(choiceAIndex);
    });

    test('handles missing shuffle order gracefully (no reordering)', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="no-shuffle-test">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier"/>
  <qti-item-body>
    <qti-choice-interaction response-identifier="RESPONSE" shuffle="true" max-choices="1">
      <qti-simple-choice identifier="A">Choice A</qti-simple-choice>
      <qti-simple-choice identifier="B">Choice B</qti-simple-choice>
    </qti-choice-interaction>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {},
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
        // No shuffleOrders provided
      });

      // Original order should be preserved (A before B)
      const choiceAIndex = template.indexOf('identifier="A"');
      const choiceBIndex = template.indexOf('identifier="B"');
      expect(choiceAIndex).toBeLessThan(choiceBIndex);
    });

    test('reorders inline-choice elements', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="inline-test">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier"/>
  <qti-item-body>
    <p>Select:
      <qti-inline-choice-interaction response-identifier="RESPONSE" shuffle="true">
        <qti-inline-choice identifier="X">Option X</qti-inline-choice>
        <qti-inline-choice identifier="Y">Option Y</qti-inline-choice>
        <qti-inline-choice identifier="Z">Option Z</qti-inline-choice>
      </qti-inline-choice-interaction>
    </p>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {},
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
        shuffleOrders: {
          RESPONSE: ['Z', 'X', 'Y'],
        },
      });

      const choiceXIndex = template.indexOf('identifier="X"');
      const choiceYIndex = template.indexOf('identifier="Y"');
      const choiceZIndex = template.indexOf('identifier="Z"');

      expect(choiceZIndex).toBeLessThan(choiceXIndex);
      expect(choiceXIndex).toBeLessThan(choiceYIndex);
    });

    test('reorders order interaction choices after the prompt', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="order-test">
  <qti-response-declaration identifier="RESPONSE" cardinality="ordered" base-type="identifier"/>
  <qti-item-body>
    <qti-order-interaction response-identifier="RESPONSE" shuffle="true">
      <qti-prompt>Put these in order</qti-prompt>
      <qti-simple-choice identifier="A">Choice A</qti-simple-choice>
      <qti-simple-choice identifier="B">Choice B</qti-simple-choice>
      <qti-simple-choice identifier="C">Choice C</qti-simple-choice>
    </qti-order-interaction>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {},
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
        shuffleOrders: {
          RESPONSE: ['C', 'A', 'B'],
        },
      });

      const promptIndex = template.indexOf('<qti-prompt');
      const choiceAIndex = template.indexOf('identifier="A"');
      const choiceBIndex = template.indexOf('identifier="B"');
      const choiceCIndex = template.indexOf('identifier="C"');

      expect(promptIndex).toBeGreaterThanOrEqual(0);
      expect(promptIndex).toBeLessThan(choiceCIndex);
      expect(choiceCIndex).toBeLessThan(choiceAIndex);
      expect(choiceAIndex).toBeLessThan(choiceBIndex);
    });

    test('reorders match interaction sets separately', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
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

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {},
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
        shuffleOrders: {
          RESPONSE_0: ['S2', 'S1'],
          RESPONSE_1: ['T2', 'T1'],
        },
      });

      // First match set: S2 should come before S1
      const s1Index = template.indexOf('identifier="S1"');
      const s2Index = template.indexOf('identifier="S2"');
      expect(s2Index).toBeLessThan(s1Index);

      // Second match set: T2 should come before T1
      const t1Index = template.indexOf('identifier="T1"');
      const t2Index = template.indexOf('identifier="T2"');
      expect(t2Index).toBeLessThan(t1Index);
    });

    test('reorders gap-match choices', async () => {
      const itemXml = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="gap-match-test">
  <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="directedPair"/>
  <qti-item-body>
    <qti-gap-match-interaction response-identifier="RESPONSE" shuffle="true">
      <qti-prompt>Fill the gaps</qti-prompt>
      <qti-gap-text identifier="W1" match-max="1">Word1</qti-gap-text>
      <qti-gap-text identifier="W2" match-max="1">Word2</qti-gap-text>
      <qti-gap-text identifier="W3" match-max="1">Word3</qti-gap-text>
      <p>Fill the <qti-gap identifier="G1"/> with <qti-gap identifier="G2"/></p>
    </qti-gap-match-interaction>
  </qti-item-body>
</qti-assessment-item>`;

      const itemDoc = parser.parseFromString(itemXml, 'text/xml');
      const template = await renderTemplate(itemDoc, {
        variables: {},
        completionStatus: 'not_attempted',
        options: resolveDeliveryOptions(),
        triesAllowed: 1,
        triesUsed: 0,
        triesRemaining: 1,
        score: null,
        shuffleOrders: {
          RESPONSE: ['W3', 'W1', 'W2'],
        },
      });

      const w1Index = template.indexOf('identifier="W1"');
      const w2Index = template.indexOf('identifier="W2"');
      const w3Index = template.indexOf('identifier="W3"');

      expect(w3Index).toBeLessThan(w1Index);
      expect(w1Index).toBeLessThan(w2Index);
      // The prompt stays ahead of the choices and the gaps' paragraph after them
      expect(template.indexOf('<qti-prompt')).toBeLessThan(w3Index);
      expect(template.indexOf('<p>')).toBeGreaterThan(w2Index);
    });
  });
});
