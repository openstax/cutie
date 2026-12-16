import { describe, expect, it } from 'vitest';
import type { DocumentMetadata } from '../types.js';
import { serializeSlateToQti } from './slateToXml.js';
import { parseXmlToSlate } from './xmlToSlate.js';

/* spell-checker: ignore rptemplates */
const template = (name: string) =>
  `<qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/${name}.xml"/>`;
const sum = (constant: string) => `<qti-response-processing><qti-set-outcome-value identifier="SCORE"><qti-sum>
  <qti-base-value base-type="integer">${constant}</qti-base-value><qti-map-response identifier="RESPONSE"/></qti-sum></qti-set-outcome-value></qti-response-processing>`;

const gte = `<qti-response-processing><qti-response-condition>
  <qti-response-if><qti-gte><qti-map-response identifier="RESPONSE"/><qti-base-value base-type="float">1</qti-base-value></qti-gte>
    <qti-set-outcome-value identifier="SCORE"><qti-base-value base-type="float">1</qti-base-value></qti-set-outcome-value></qti-response-if>
  <qti-response-else><qti-set-outcome-value identifier="SCORE"><qti-base-value base-type="float">0</qti-base-value></qti-set-outcome-value></qti-response-else>
  </qti-response-condition></qti-response-processing>`;

const item = (correct: string, key: string | null, processing: string) => `<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="i" title="t">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="integer">
    <qti-correct-response><qti-value>${correct}</qti-value></qti-correct-response>
    ${key === null ? '' : `<qti-mapping default-value="0"><qti-map-entry map-key="${key}" mapped-value="1"/></qti-mapping>`}
  </qti-response-declaration>
  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float"/>
  <qti-item-body><p>Keep <qti-text-entry-interaction response-identifier="RESPONSE"/></p></qti-item-body>
  ${processing}</qti-assessment-item>`;

describe('an item with an integer value core can\'t read', () => {
  it.each([
    ['a map key', item('2', '2.5', template('map_response')), 'custom', 'map-key="2.5"'],
    ['a correct response beside a mapping', item('2.5', '2', template('map_response')), 'sumScores', '<qti-value>2.5</qti-value>'],
    ['a correct response full credit is read from', item('2.5', '2', gte), 'custom', '<qti-value>2.5</qti-value>'],
    ['a correct response without a mapping', item('2.5', null, template('match_correct')), 'allCorrect', '<qti-value>2.5</qti-value>'],
    ['a constant', item('2', '2', sum('1.0')), 'custom', '<qti-base-value base-type="integer">1.0</qti-base-value>'],
  ])('opens and saves with %s as written', (_name, xml, mode, text) => {
    const nodes = parseXmlToSlate(xml);
    expect((nodes[0] as DocumentMetadata).responseProcessing.mode).toBe(mode);
    const result = serializeSlateToQti(nodes, xml);
    expect(result.errors).toBeUndefined();
    expect(result.xml).toContain('Keep');
    expect(result.xml).toContain(text);
  });

  it('reports the value when a managed mode needs it', () => {
    const xml = item('2', '2.5', template('map_response'));
    const nodes = parseXmlToSlate(xml);
    (nodes[0] as DocumentMetadata).responseProcessing = { mode: 'sumScores' };
    const result = serializeSlateToQti(nodes, xml);
    expect(result.errors?.map((error) => error.message)).toEqual([
      'Couldn\'t regenerate response processing: "2.5" isn\'t a valid integer (qti-response-declaration RESPONSE > qti-mapping > qti-map-entry)',
    ]);
    expect(result.xml).toContain('map_response.xml');
  });

  it('opens an item with a blank map key in its managed mode', () => {
    const nodes = parseXmlToSlate(item('2', '', template('map_response')));
    expect((nodes[0] as DocumentMetadata).responseProcessing.mode).toBe('sumScores');
  });

  it('returns to its scoring mode once fixed and reopened', () => {
    const bad = item('2', '2.5', template('map_response'));
    const saved = serializeSlateToQti(parseXmlToSlate(bad), bad).xml;
    expect((parseXmlToSlate(saved)[0] as DocumentMetadata).responseProcessing.mode).toBe('custom');
    const fixed = saved.replace('map-key="2.5"', 'map-key="2"');
    expect((parseXmlToSlate(fixed)[0] as DocumentMetadata).responseProcessing.mode).toBe('sumScores');
  });
});
