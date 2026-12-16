import { DOMParser } from '@xmldom/xmldom';
import { describe, expect, test } from 'vitest';
// Test fixture only: the official 1EdTech example the example app carries
import { item as templateImageItem } from '../../../cutie-example/src/example-items/spec-template-image.js';
import { beginAttempt, renderPreview, resumeAttempt } from '../index.js';
import { plainValues, submitValues } from '../testing/plainValues.js';

const speeds: Record<string, number> = { plane: 600, train: 200, bus: 50 };

describe('template conditionals on the official template_image example', () => {
  test.each(Array.from({ length: 10 }, (_, i) => i))('shows only the transport template processing chose (run %i)', async () => {
    const { state, template } = await beginAttempt(templateImageItem);
    const transport = plainValues(state.variables).TRANSPORT as string;
    const doc = new DOMParser().parseFromString(template, 'text/xml');
    const images = Array.from(doc.getElementsByTagName('img')).map((img) => img.getAttribute('src'));

    expect(images).toEqual([`images/${transport}.png`]);
    // The picture reaches the client as plain content, with no template element around it
    expect(doc.getElementsByTagName('qti-template-inline')).toHaveLength(0);
    expect(template).toContain(`average speed of ${speeds[transport]} km/h`);

    // The correct response template processing set is this attempt's
    expect(plainValues(state.correctResponses)).toEqual({ RESPONSE: 3 * speeds[transport] });
    const result = await submitValues({ RESPONSE: String(3 * speeds[transport]) }, state, templateImageItem);
    expect(plainValues(result.state.variables).SCORE).toBe(1);
  });
});

// Items for the show-hide and feedback attribute checks. The template processing
// sets T to "x", so a template element with identifier "x" is the one shown.
const setTemplateValue =
  '<qti-template-processing><qti-set-template-value identifier="T"><qti-base-value base-type="identifier">x</qti-base-value></qti-set-template-value></qti-template-processing>';

function visibilityItem(body: string, { after = '', score = true } = {}): string {
  return `<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="i" title="t" adaptive="false" time-dependent="false">
  <qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier"><qti-correct-response><qti-value>A</qti-value></qti-correct-response></qti-response-declaration>
  <qti-response-declaration identifier="R2" cardinality="single" base-type="identifier"><qti-correct-response><qti-value>A</qti-value></qti-correct-response></qti-response-declaration>
  <qti-outcome-declaration identifier="FEEDBACK" cardinality="single" base-type="identifier"/>
  ${score ? '<qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float"/>' : ''}
  <qti-template-declaration identifier="T" cardinality="single" base-type="identifier"/>${setTemplateValue}
  <qti-item-body>${choiceInteraction('RESPONSE')}${body}</qti-item-body>
  <qti-response-processing><qti-set-outcome-value identifier="FEEDBACK"><qti-variable identifier="RESPONSE"/></qti-set-outcome-value></qti-response-processing>${after}
</qti-assessment-item>`;
}

const choiceInteraction = (id: string) =>
  `<qti-choice-interaction response-identifier="${id}" max-choices="1"><qti-simple-choice identifier="A">a</qti-simple-choice><qti-simple-choice identifier="B">b</qti-simple-choice></qti-choice-interaction>`;
const feedbackBlock = (attrs: string, content = '<p>SECRET</p>') =>
  `<qti-feedback-block ${attrs}><qti-content-body>${content}</qti-content-body></qti-feedback-block>`;
const feedbackInline = (attrs: string) => `<p><qti-feedback-inline ${attrs}>SECRET</qti-feedback-inline></p>`;
const feedbackIds = 'outcome-identifier="FEEDBACK" identifier="A"';

describe('feedback without show-hide', () => {
  test.each([
    ['block', feedbackBlock(feedbackIds)],
    ['inline', feedbackInline(feedbackIds)],
  ])('%s follows the default, show', async (_name, body) => {
    const xml = visibilityItem(body);
    const { state, template } = await beginAttempt(xml);
    expect(template).not.toContain('SECRET');
    expect((await submitValues({ RESPONSE: 'B' }, state, xml)).template).not.toContain('SECRET');
    expect((await submitValues({ RESPONSE: 'A' }, state, xml)).template).toContain('SECRET');
  });

  test('an interaction in it is not judged while the feedback is hidden', async () => {
    const xml = visibilityItem(feedbackBlock('outcome-identifier="FEEDBACK" identifier="B"', choiceInteraction('R2')), { score: false });
    const { state } = await beginAttempt(xml, undefined, { showEvaluation: 'correctness' });
    const result = await submitValues({ RESPONSE: 'A' }, state, xml);
    expect(result.template).toContain('data-cutie-evaluation="correct"');
  });

  test('the preview with all feedback shows it', async () => {
    expect(await renderPreview(visibilityItem(feedbackBlock(feedbackIds)))).toContain('SECRET');
  });
});

describe('feedback with show and hide', () => {
  test.each([
    ['show', 'B', false],
    ['show', 'A', true],
    ['hide', 'B', true],
    ['hide', 'A', false],
  ])('%s after answering %s', async (showHide, answer, shown) => {
    for (const body of [feedbackBlock(`${feedbackIds} show-hide="${showHide}"`), feedbackInline(`${feedbackIds} show-hide="${showHide}"`)]) {
      const xml = visibilityItem(body, { after: `<qti-modal-feedback ${feedbackIds} show-hide="${showHide}">SECRET</qti-modal-feedback>` });
      const { state, template } = await beginAttempt(xml);
      // Each occurrence is one element: hidden feedback leaves one piece of text, shown leaves three
      expect(template.split('SECRET')).toHaveLength(showHide === 'hide' ? 3 : 1);
      const result = await submitValues({ RESPONSE: answer }, state, xml);
      expect(result.template.split('SECRET')).toHaveLength(shown ? 3 : 1);
    }
  });
});

describe('invalid show-hide and missing feedback attributes', () => {
  const cases: [string, string, string][] = [
    ['unknown text on block feedback', visibilityItem(feedbackBlock(`${feedbackIds} show-hide="SHOW"`)), '<qti-feedback-block> unsupported show-hide: "SHOW"'],
    ['padded text on inline feedback', visibilityItem(feedbackInline(`${feedbackIds} show-hide=" show "`)), '<qti-feedback-inline> unsupported show-hide: " show "'],
    ['empty text on block feedback', visibilityItem(feedbackBlock(`${feedbackIds} show-hide=""`)), '<qti-feedback-block> unsupported show-hide: ""'],
    ['modal feedback without show-hide', visibilityItem('', { after: `<qti-modal-feedback ${feedbackIds}>SECRET</qti-modal-feedback>` }), '<qti-modal-feedback> requires a show-hide attribute'],
    ['feedback without outcome-identifier', visibilityItem(feedbackBlock('identifier="A" show-hide="show"')), '<qti-feedback-block> requires a outcome-identifier attribute'],
    ['feedback without identifier', visibilityItem(feedbackBlock('outcome-identifier="FEEDBACK" show-hide="show"')), '<qti-feedback-block> requires a identifier attribute'],
    ['a template block with unknown text', visibilityItem('<qti-template-block template-identifier="T" identifier="x" show-hide="Hide"><p>t</p></qti-template-block>'), '<qti-template-block> unsupported show-hide: "Hide"'],
    ['unknown text inside a template block that is not shown', visibilityItem(`<qti-template-block template-identifier="T" identifier="y">${feedbackBlock(`${feedbackIds} show-hide="SHOW"`)}</qti-template-block>`), 'unsupported show-hide: "SHOW"'],
    ['unknown text inside a scorer rubric', visibilityItem('<qti-rubric-block view="scorer"><qti-content-body><qti-template-block template-identifier="T" identifier="x" show-hide="Hide"><p>t</p></qti-template-block></qti-content-body></qti-rubric-block>'), 'unsupported show-hide: "Hide"'],
  ];

  describe.each(cases)('%s', (_name, xml, message) => {
    test.each([
      ['beginAttempt', () => beginAttempt(xml)],
      ['beginAttempt with smart max tries', () => beginAttempt(xml, undefined, { maxTries: 'smart' })],
      ['renderPreview', () => renderPreview(xml)],
      ['compact renderPreview', () => renderPreview(xml, undefined, { compact: true })],
    ])('%s throws', async (_entry, run) => {
      await expect(run()).rejects.toThrow(message);
    });
  });

  test('show-hide with no template-identifier is not read', async () => {
    const xml = visibilityItem(choiceInteraction('R2').replace('identifier="A"', 'identifier="A" show-hide="nope"'));
    await expect(beginAttempt(xml)).resolves.toBeTruthy();
  });

  test('a qti-simple-associable-choice without show-hide follows show', async () => {
    const choice = (id: string) =>
      `<qti-simple-associable-choice identifier="${id}" match-max="1" template-identifier="T">${id}!</qti-simple-associable-choice>`;
    const { template } = await beginAttempt(
      visibilityItem(`<qti-match-interaction response-identifier="R2"><qti-simple-match-set>${choice('x')}${choice('y')}</qti-simple-match-set><qti-simple-match-set/></qti-match-interaction>`)
    );
    expect(template).toContain('x!');
    expect(template).not.toContain('y!');
  });
});

describe('feedback with an empty identifier', () => {
  test('begins, and matches nothing, not even an empty outcome', async () => {
    const ids = 'outcome-identifier="FEEDBACK" identifier="" show-hide="show"';
    const xml = visibilityItem(feedbackBlock(ids) + feedbackInline(ids), { after: `<qti-modal-feedback ${ids}>SECRET</qti-modal-feedback>` });
    const { state, template } = await beginAttempt(xml);
    expect(template).not.toContain('SECRET');
    const empty = { ...state, variables: { ...state.variables, FEEDBACK: { base: null } } };
    expect((await resumeAttempt(empty, xml)).template).not.toContain('SECRET');
  });
});

describe('resuming an attempt begun before the attributes were checked', () => {
  test.each([
    ['unknown show-hide text', feedbackBlock(`${feedbackIds} show-hide="SHOW"`)],
    ['a missing identifier', feedbackBlock('outcome-identifier="FEEDBACK"')],
  ])('%s hides the feedback without throwing, whatever the outcome', async (_name, body) => {
    const { state } = await beginAttempt(visibilityItem(''));
    const empty = { ...state, variables: { ...state.variables, FEEDBACK: { base: null } } };
    for (const resumed of [state, empty]) {
      expect((await resumeAttempt(resumed, visibilityItem(body))).template).not.toContain('SECRET');
    }
  });
});
