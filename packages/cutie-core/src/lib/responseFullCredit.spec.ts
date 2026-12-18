/* spell-checker: ignore Paris Lyon */
import { DOMParser } from '@xmldom/xmldom';
import { describe, expect, test } from 'vitest';
import { getResponseFullCredit } from './responseFullCredit.js';

const parser = new DOMParser();

const item = (declaration: string, interaction: string) => parser.parseFromString(`
  <qti-assessment-item>
    ${declaration}
    <qti-item-body>${interaction}</qti-item-body>
  </qti-assessment-item>
`, 'text/xml');

/** A multiple choice item with choices A, B and C, each worth 1 */
const choiceItem = (maxChoices: string, correct: string[] | null, entries = ['A', 'B', 'C']) => item(`
  <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier">
    ${correct ? `<qti-correct-response>${correct.map((value) => `<qti-value>${value}</qti-value>`).join('')}</qti-correct-response>` : ''}
    <qti-mapping default-value="0">
      ${entries.map((key) => `<qti-map-entry map-key="${key}" mapped-value="1"/>`).join('')}
    </qti-mapping>
  </qti-response-declaration>`, `
  <qti-choice-interaction response-identifier="RESPONSE" max-choices="${maxChoices}">
    <qti-simple-choice identifier="A">A</qti-simple-choice>
    <qti-simple-choice identifier="B">B</qti-simple-choice>
    <qti-simple-choice identifier="C">C</qti-simple-choice>
  </qti-choice-interaction>`);

describe('getResponseFullCredit', () => {
  test('is what the correct response maps to, before the inferred maximum', () => {
    expect(getResponseFullCredit(choiceItem('0', ['A']), 'RESPONSE')).toBe(1);
    expect(getResponseFullCredit(choiceItem('2', null), 'RESPONSE')).toBe(2);
  });

  test('is null when neither is above 0, or without a mapping', () => {
    expect(getResponseFullCredit(choiceItem('0', ['A'], []), 'RESPONSE')).toBeNull();
    const unmapped = item(`
      <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
        <qti-correct-response><qti-value>A</qti-value></qti-correct-response>
      </qti-response-declaration>`, '');
    expect(getResponseFullCredit(unmapped, 'RESPONSE')).toBeNull();
  });

  test('ignores a default that is not a number when every choice has an entry', () => {
    const itemDoc = item(`
      <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier">
        <qti-mapping default-value="">
          <qti-map-entry map-key="A" mapped-value="1"/><qti-map-entry map-key="B" mapped-value="1"/>
        </qti-mapping>
      </qti-response-declaration>`, `
      <qti-choice-interaction response-identifier="RESPONSE" max-choices="0">
        <qti-simple-choice identifier="A">A</qti-simple-choice>
        <qti-simple-choice identifier="B">B</qti-simple-choice>
      </qti-choice-interaction>`);
    expect(getResponseFullCredit(itemDoc, 'RESPONSE')).toBe(2);
  });

  test('is null when the correct response maps to INF', () => {
    const itemDoc = item(`
      <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
        <qti-correct-response><qti-value>A</qti-value></qti-correct-response>
        <qti-mapping><qti-map-entry map-key="A" mapped-value="INF"/></qti-mapping>
      </qti-response-declaration>`, '');
    expect(getResponseFullCredit(itemDoc, 'RESPONSE')).toBeNull();
  });
});
