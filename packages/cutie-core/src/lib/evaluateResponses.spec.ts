/* spell-checker: ignore Paris Lyon */
import { DOMParser } from '@xmldom/xmldom';
import { describe, expect, test } from 'vitest';
import { evaluateResponse, getResponseFullCredit } from './evaluateResponses.js';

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

describe('evaluateResponse', () => {
  test('judges a full-credit answer correct when max-choices limits what can be selected', () => {
    const itemDoc = choiceItem('2', ['A', 'B']);
    expect(evaluateResponse(itemDoc, 'RESPONSE', { RESPONSE: ['A', 'B'] })).toBe('correct');
    expect(evaluateResponse(itemDoc, 'RESPONSE', { RESPONSE: ['B', 'C'] })).toBe('correct');
    expect(evaluateResponse(itemDoc, 'RESPONSE', { RESPONSE: ['A'] })).toBe('partial');
    expect(evaluateResponse(itemDoc, 'RESPONSE', { RESPONSE: [] })).toBe('incorrect');
  });

  test('maps a repeated value once, so it cannot reach full credit alone', () => {
    const itemDoc = choiceItem('2', ['A', 'B']);
    expect(evaluateResponse(itemDoc, 'RESPONSE', { RESPONSE: ['A', 'A', 'A'] })).toBe('partial');
  });

  test('judges the correct response correct even when another response maps higher', () => {
    const itemDoc = item(`
      <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string">
        <qti-correct-response><qti-value>Paris</qti-value></qti-correct-response>
        <qti-mapping default-value="0">
          <qti-map-entry map-key="Paris" mapped-value="1"/>
          <qti-map-entry map-key="Paris, France" mapped-value="2"/>
        </qti-mapping>
      </qti-response-declaration>`, '<p><qti-text-entry-interaction response-identifier="RESPONSE"/></p>');
    expect(evaluateResponse(itemDoc, 'RESPONSE', { RESPONSE: 'Paris' })).toBe('correct');
    expect(evaluateResponse(itemDoc, 'RESPONSE', { RESPONSE: 'Paris, France' })).toBe('correct');
    expect(evaluateResponse(itemDoc, 'RESPONSE', { RESPONSE: 'Lyon' })).toBe('incorrect');
  });

  test('judges against the inferred maximum without a correct response', () => {
    const itemDoc = choiceItem('2', null);
    expect(evaluateResponse(itemDoc, 'RESPONSE', { RESPONSE: ['A', 'C'] })).toBe('correct');
    expect(evaluateResponse(itemDoc, 'RESPONSE', { RESPONSE: ['A'] })).toBe('partial');
  });

  test('judges a gap match whose positive pairs cannot all be placed at once', () => {
    // C also earns full credit in G2, but only one choice fits a gap
    const itemDoc = item(`
      <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="directedPair">
        <qti-correct-response><qti-value>A G1</qti-value><qti-value>B G2</qti-value></qti-correct-response>
        <qti-mapping default-value="0">
          <qti-map-entry map-key="A G1" mapped-value="1"/>
          <qti-map-entry map-key="B G2" mapped-value="1"/>
          <qti-map-entry map-key="C G2" mapped-value="1"/>
        </qti-mapping>
      </qti-response-declaration>`, `
      <qti-gap-match-interaction response-identifier="RESPONSE" max-associations="0">
        <qti-gap-text identifier="A" match-max="1">A</qti-gap-text>
        <qti-gap-text identifier="B" match-max="1">B</qti-gap-text>
        <qti-gap-text identifier="C" match-max="1">C</qti-gap-text>
        <p><qti-gap identifier="G1"/> and <qti-gap identifier="G2"/></p>
      </qti-gap-match-interaction>`);
    expect(evaluateResponse(itemDoc, 'RESPONSE', { RESPONSE: ['A G1', 'B G2'] })).toBe('correct');
    expect(evaluateResponse(itemDoc, 'RESPONSE', { RESPONSE: ['A G1', 'C G2'] })).toBe('correct');
    expect(evaluateResponse(itemDoc, 'RESPONSE', { RESPONSE: ['A G1'] })).toBe('partial');
    expect(evaluateResponse(itemDoc, 'RESPONSE', { RESPONSE: ['B G1'] })).toBe('incorrect');
  });

  test('falls back to the correct response when the mapping awards nothing', () => {
    const itemDoc = choiceItem('0', ['A'], []);
    expect(evaluateResponse(itemDoc, 'RESPONSE', { RESPONSE: ['A'] })).toBe('correct');
    expect(evaluateResponse(itemDoc, 'RESPONSE', { RESPONSE: ['A', 'B'] })).toBe('incorrect');
  });

  test('compares a response mapped to a value that is not a number with the correct response', () => {
    const itemDoc = item(`
      <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
        <qti-correct-response><qti-value>A</qti-value></qti-correct-response>
        <qti-mapping default-value=""><qti-map-entry map-key="A" mapped-value="1"/></qti-mapping>
      </qti-response-declaration>`, '');
    expect(evaluateResponse(itemDoc, 'RESPONSE', { RESPONSE: 'B' })).toBe('incorrect');
    expect(evaluateResponse(itemDoc, 'RESPONSE', { RESPONSE: 'A' })).toBe('correct');
  });

  test('gives no verdict on a response mapped to a value that is not a number without a correct response', () => {
    // Both choices have an entry, so full credit is 2; Z isn't one of them, so it maps to the default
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
    expect(evaluateResponse(itemDoc, 'RESPONSE', { RESPONSE: ['Z'] })).toBeNull();
  });

  test('gives no verdict without a full-credit value or a correct response', () => {
    const itemDoc = choiceItem('0', null, []);
    expect(evaluateResponse(itemDoc, 'RESPONSE', { RESPONSE: ['A'] })).toBeNull();
  });
});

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

  test('is null when the correct response maps to INF', () => {
    const itemDoc = item(`
      <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
        <qti-correct-response><qti-value>A</qti-value></qti-correct-response>
        <qti-mapping><qti-map-entry map-key="A" mapped-value="INF"/></qti-mapping>
      </qti-response-declaration>`, '');
    expect(getResponseFullCredit(itemDoc, 'RESPONSE')).toBeNull();
  });
});
