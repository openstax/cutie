import { DOMParser } from '@xmldom/xmldom';
import { describe, expect, test } from 'vitest';
import { beginAttempt, renderPreview, submitResponse } from '../index.js';
import type { DeliveryOptions } from '../types.js';

interface GapItem {
  correct: string[];
  /** Map entries as "choice gap=value"; no mapping when omitted */
  mapping?: string[];
  choices?: string[];
  gaps?: string[];
  matchMax?: string;
}

/** A gap-match item scored by its mapping (or the correct response without one) */
function gapItem({ correct, mapping, choices = ['A', 'B', 'C'], gaps = ['X', 'Y'], matchMax = '1' }: GapItem): string {
  const mappingXml = mapping
    ? `<qti-mapping default-value="0">${mapping.map((entry) => {
      const [key, value] = entry.split('=');
      return `<qti-map-entry map-key="${key}" mapped-value="${value}"/>`;
    }).join('')}</qti-mapping>`
    : '';
  const scoring = mapping
    ? '<qti-set-outcome-value identifier="SCORE"><qti-map-response identifier="RESPONSE"/></qti-set-outcome-value>'
    : '';
  return `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="key-answer" title="Key answer"
  adaptive="false" time-dependent="false">
  <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="directedPair">
    <qti-correct-response>${correct.map((value) => `<qti-value>${value}</qti-value>`).join('')}</qti-correct-response>
    ${mappingXml}
  </qti-response-declaration>
  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value><qti-value>0</qti-value></qti-default-value>
  </qti-outcome-declaration>
  <qti-item-body>
    <qti-gap-match-interaction response-identifier="RESPONSE">
      ${choices.map((id) => `<qti-gap-text identifier="${id}" match-max="${matchMax}">${id}</qti-gap-text>`).join('')}
      <p>${gaps.map((id) => `<qti-gap identifier="${id}"/>`).join(' ')}</p>
    </qti-gap-match-interaction>
  </qti-item-body>
  <qti-response-processing>${scoring}</qti-response-processing>
</qti-assessment-item>`;
}

/** Every pairing of choices and gaps, each worth 1 */
const anyOrder = (choices: string[], gaps: string[]): string[] =>
  choices.flatMap((choice) => gaps.map((gap) => `${choice} ${gap}=1`));

/** A and B in X and Y, either order */
const eitherOrder = gapItem({ correct: ['A X', 'B Y'], mapping: anyOrder(['A', 'B'], ['X', 'Y']) });

const finished: DeliveryOptions = { showEvaluation: 'correctResponse', maxTries: 1 };

async function finish(itemXml: string, response: string[], options: DeliveryOptions = finished): Promise<Document> {
  const begun = await beginAttempt(itemXml, undefined, options);
  const result = await submitResponse({ RESPONSE: response }, begun.state, itemXml);
  return new DOMParser().parseFromString(result.template, 'text/xml') as unknown as Document;
}

/** Each gap with an answer to show, as "gap=choice" */
const answers = (doc: Document): string[] =>
  Array.from(doc.getElementsByTagName('qti-gap'))
    .filter((gap) => gap.hasAttribute('data-cutie-key-answer'))
    .map((gap) => `${gap.getAttribute('identifier')}=${gap.getAttribute('data-cutie-key-answer')}`);

describe('markKeyAnswers', () => {
  describe('two gaps that take A and B in either order', () => {
    test('shows the correct choice when it is free', async () => {
      expect(answers(await finish(eitherOrder, ['A X', 'C Y']))).toEqual(['Y=B']);
    });

    test('shows the other accepted choice when an accepted placement uses the correct one', async () => {
      expect(answers(await finish(eitherOrder, ['B X', 'C Y']))).toEqual(['Y=A']);
      expect(answers(await finish(eitherOrder, ['C X', 'A Y']))).toEqual(['X=B']);
    });

    test('shows nothing when every gap holds an accepted choice', async () => {
      expect(answers(await finish(eitherOrder, ['B X', 'A Y']))).toEqual([]);
      expect(answers(await finish(eitherOrder, ['A X', 'B Y']))).toEqual([]);
    });

    test('shows the correct choices when no gap holds one that belongs', async () => {
      expect(answers(await finish(eitherOrder, ['C X']))).toEqual(['X=A', 'Y=B']);
      expect(answers(await finish(eitherOrder, []))).toEqual(['X=A', 'Y=B']);
    });
  });

  test('never suggests one choice in two gaps beyond its match-max', async () => {
    const item = gapItem({
      correct: ['A X', 'B Y', 'C Z'],
      mapping: anyOrder(['A', 'B', 'C'], ['X', 'Y', 'Z']),
      choices: ['A', 'B', 'C', 'D'],
      gaps: ['X', 'Y', 'Z'],
    });
    // B in X takes Y's correct choice; Z keeps C, so Y gets A
    expect(answers(await finish(item, ['B X', 'D Y']))).toEqual(['Y=A', 'Z=C']);
  });

  test('a choice placed where it does not belong uses nothing up', async () => {
    const item = gapItem({ correct: ['A X', 'B Y'], mapping: ['A X=1', 'B Y=1'], gaps: ['X', 'Y', 'Z'] });
    expect(answers(await finish(item, ['B X', 'A Z']))).toEqual(['X=A', 'Y=B']);
  });

  test('a choice that may be used more than once is not used up by one placement', async () => {
    for (const matchMax of ['0', '2']) {
      const item = gapItem({ correct: ['A X', 'B Y'], mapping: anyOrder(['A', 'B'], ['X', 'Y']), matchMax });
      expect(answers(await finish(item, ['B X', 'C Y']))).toEqual(['Y=B']);
    }
  });

  test('takes the first free choice the correct response gives a gap', async () => {
    const item = gapItem({ correct: ['A X', 'B X', 'C Y'], mapping: ['A X=1', 'B X=1', 'C Y=1'] });
    expect(answers(await finish(item, ['C X']))).toEqual(['X=A', 'Y=C']);
    // C in X doesn't belong; A is free
    expect(answers(await finish(item, ['A Y']))).toEqual(['X=A', 'Y=C']);
  });

  test('falls back to the correct choice when every accepted choice is used', async () => {
    const item = gapItem({
      correct: ['A X', 'B Y'],
      mapping: ['A X=1', 'B X=1', 'B Y=1'],
    });
    // B in X is accepted and uses B, which Y alone accepts
    expect(answers(await finish(item, ['B X', 'C Y']))).toEqual(['Y=B']);
  });

  test('suggests no choice worth less than the correct one there', async () => {
    const item = gapItem({ correct: ['A X', 'B Y'], mapping: ['A X=1', 'B X=1', 'B Y=1', 'A Y=0.5'] });
    expect(answers(await finish(item, ['B X', 'C Y']))).toEqual(['Y=B']);
  });

  test('looks for an accepted choice in document order, text and image choices together', async () => {
    const item = gapItem({ correct: ['A X', 'B Y'], mapping: ['A X=1', 'B X=1', 'B Y=1', 'I Y=1', 'C Y=1'] })
      .replace('<qti-gap-text identifier="C"', '<qti-gap-img identifier="I" match-max="1"><img src="i.png" alt="I"/></qti-gap-img><qti-gap-text identifier="C"');
    expect(answers(await finish(item, ['B X']))).toEqual(['Y=I']);
  });

  test('is greedy: a gap may fall back on a used choice where another assignment would not', async () => {
    // X takes A, its first correct choice, leaving Y only A; X=B, Y=A would repeat nothing
    const item = gapItem({ correct: ['A X', 'B X', 'A Y'] });
    expect(answers(await finish(item, []))).toEqual(['X=A', 'Y=A']);
  });

  test('without a mapping, shows the correct choices', async () => {
    const item = gapItem({ correct: ['A X', 'B Y'] });
    expect(answers(await finish(item, ['A X', 'C Y']))).toEqual(['Y=B']);
  });

  test('marks nothing unless the correct response is shown', async () => {
    const doc = await finish(eitherOrder, ['B X', 'C Y'], { showEvaluation: 'correctness', maxTries: 1 });
    expect(answers(doc)).toEqual([]);
  });

  test('marks nothing on a fresh try or in a preview', async () => {
    const retry = await finish(eitherOrder, ['B X', 'C Y'], { showEvaluation: 'correctResponse', maxTries: 2 });
    expect(answers(retry)).toEqual([]);
    const preview = new DOMParser().parseFromString(await renderPreview(eitherOrder), 'text/xml');
    expect(answers(preview as unknown as Document)).toEqual([]);
  });

  test('strips an authored copy of the mark', async () => {
    const authored = eitherOrder.replace('<qti-gap identifier="X"/>', '<qti-gap identifier="X" data-cutie-key-answer="C"/>');
    expect(answers(await finish(authored, ['A X', 'B Y']))).toEqual([]);
  });
});
