/* spell-checker: ignore hottext */
import { DOMParser } from '@xmldom/xmldom';
import { describe, expect, test } from 'vitest';
import { beginAttempt, renderPreview } from '../index.js';
import { submitValues } from '../testing/plainValues.js';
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
    <qti-gap-match-interaction response-identifier="RESPONSE" max-associations="0">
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
  const result = await submitValues({ RESPONSE: response }, begun.state, itemXml);
  return new DOMParser().parseFromString(result.template, 'text/xml') as unknown as Document;
}

const idOf = (element: Element) => element.getAttribute('identifier') || element.getAttribute('response-identifier');

/** Each holder with an answer to show, as "holder=values" */
const answers = (doc: Document, tag = 'qti-gap'): string[] =>
  Array.from(doc.getElementsByTagName(tag))
    .filter((holder) => holder.getAttribute('data-cutie-key-answer'))
    .map((holder) => `${idOf(holder)}=${holder.getAttribute('data-cutie-key-answer')}`);

/** The holders core stamped at all, with an answer to show or none */
const stamped = (doc: Document, tag = 'qti-gap'): string[] =>
  Array.from(doc.getElementsByTagName(tag))
    .filter((holder) => holder.hasAttribute('data-cutie-key-answer'))
    .map((holder) => idOf(holder) ?? '');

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

    test('stamps every gap, a full one with nothing to show', async () => {
      const doc = await finish(eitherOrder, ['B X', 'A Y']);
      expect(stamped(doc)).toEqual(['X', 'Y']);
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
    expect(stamped(doc)).toEqual([]);
  });

  test('marks nothing on a fresh try or in a preview', async () => {
    // A declared maximum gives the try a verdict, so a wrong answer gets a fresh try
    const withMaximum = eitherOrder.replace('<qti-item-body>', '<qti-outcome-declaration identifier="MAXSCORE" cardinality="single" base-type="float"><qti-default-value><qti-value>2</qti-value></qti-default-value></qti-outcome-declaration><qti-item-body>');
    const retry = await finish(withMaximum, ['B X', 'C Y'], { showEvaluation: 'correctResponse', maxTries: 2 });
    expect(stamped(retry)).toEqual([]);
    const preview = new DOMParser().parseFromString(await renderPreview(eitherOrder), 'text/xml');
    expect(stamped(preview as unknown as Document)).toEqual([]);
  });

  test('strips an authored copy of the mark', async () => {
    const authored = eitherOrder.replace('<qti-gap identifier="X"/>', '<qti-gap identifier="X" data-cutie-key-answer="C"/>');
    expect(answers(await finish(authored, ['A X', 'B Y']))).toEqual([]);
  });

  describe('match interaction: each target shows the sources it still needs', () => {
    interface MatchItem {
      correct: string[];
      mapping?: string[];
      sources?: string[];
      targets?: string[];
      targetMatchMax?: string;
      sourceMatchMax?: string;
    }

    function matchItem({ correct, mapping, sources = ['S1', 'S2', 'S3'], targets = ['T1', 'T2'], targetMatchMax = '1', sourceMatchMax = '1' }: MatchItem): string {
      return gapItem({ correct, mapping })
        .replace(/<qti-gap-match-interaction[\s\S]*<\/qti-gap-match-interaction>/, `
          <qti-match-interaction response-identifier="RESPONSE" max-associations="0">
            <qti-simple-match-set>
              ${sources.map((id) => `<qti-simple-associable-choice identifier="${id}" match-max="${sourceMatchMax}">${id}</qti-simple-associable-choice>`).join('')}
            </qti-simple-match-set>
            <qti-simple-match-set>
              ${targets.map((id) => `<qti-simple-associable-choice identifier="${id}" match-max="${targetMatchMax}">${id}</qti-simple-associable-choice>`).join('')}
            </qti-simple-match-set>
          </qti-match-interaction>`);
    }

    const TARGET = 'qti-simple-associable-choice';
    const either = matchItem({ correct: ['S1 T1', 'S2 T2'], mapping: anyOrder(['S1', 'S2'], ['T1', 'T2']) });

    test('shows the other accepted source when an accepted pair uses the correct one', async () => {
      expect(answers(await finish(either, ['S2 T1', 'S3 T2']), TARGET)).toEqual(['T2=S1']);
    });

    test('shows the correct source when it is free', async () => {
      expect(answers(await finish(either, ['S1 T1']), TARGET)).toEqual(['T2=S2']);
    });

    test('stamps every target and no source, a full target with nothing to show', async () => {
      const doc = await finish(either, ['S2 T1', 'S1 T2']);
      expect(answers(doc, TARGET)).toEqual([]);
      expect(stamped(doc, TARGET)).toEqual(['T1', 'T2']);
    });

    test('shows every source a target that holds several still needs', async () => {
      const item = matchItem({ correct: ['S1 T1', 'S2 T1', 'S3 T2'], targetMatchMax: '0' });
      expect(answers(await finish(item, ['S1 T1']), TARGET)).toEqual(['T1=S2', 'T2=S3']);
      expect(answers(await finish(item, []), TARGET)).toEqual(['T1=S1 S2', 'T2=S3']);
    });

    test('counts a repeated pair once, so it does not hide a source the target still needs', async () => {
      const item = matchItem({ correct: ['S1 T1', 'S2 T1'], targetMatchMax: '0', sourceMatchMax: '0' });
      expect(answers(await finish(item, ['S1 T1', 'S1 T1']), TARGET)).toEqual(['T1=S2']);
    });

    test('shows one of the alternatives for a target that holds one', async () => {
      const item = matchItem({ correct: ['S1 T1', 'S2 T1'] });
      expect(answers(await finish(item, []), TARGET)).toEqual(['T1=S1']);
      expect(answers(await finish(item, ['S2 T1']), TARGET)).toEqual([]);
    });
  });

  describe('choice and hottext: the interaction shows the options still needed', () => {
    function choiceItem(correct: string[], mapping?: string[], interaction = 'choice'): string {
      const [tag, option] = interaction === 'choice'
        ? ['qti-choice-interaction', 'qti-simple-choice']
        : ['qti-hottext-interaction', 'qti-hottext'];
      return gapItem({ correct: [], mapping })
        .replace('base-type="directedPair"', 'base-type="identifier"')
        .replace(/<qti-correct-response>[\s\S]*?<\/qti-correct-response>/,
          `<qti-correct-response>${correct.map((value) => `<qti-value>${value}</qti-value>`).join('')}</qti-correct-response>`)
        .replace(/<qti-gap-match-interaction[\s\S]*<\/qti-gap-match-interaction>/, `
          <${tag} response-identifier="RESPONSE" max-choices="0"><p>
            ${['A', 'B', 'C', 'D'].map((id) => `<${option} identifier="${id}">${id}</${option}>`).join(' ')}
          </p></${tag}>`);
    }

    const CHOICE = 'qti-choice-interaction';
    /* Any two of A, B and C */
    const anyTwo = choiceItem(['A', 'B'], ['A=1', 'B=1', 'C=1']);

    test('shows nothing when accepted options make up for unchosen correct ones', async () => {
      const doc = await finish(anyTwo, ['A', 'C']);
      expect(answers(doc, CHOICE)).toEqual([]);
      expect(stamped(doc, CHOICE)).toEqual(['RESPONSE']);
    });

    test('shows as many unchosen correct options as are still needed', async () => {
      expect(answers(await finish(anyTwo, ['A']), CHOICE)).toEqual(['RESPONSE=B']);
      expect(answers(await finish(anyTwo, ['C', 'D']), CHOICE)).toEqual(['RESPONSE=A']);
      expect(answers(await finish(anyTwo, []), CHOICE)).toEqual(['RESPONSE=A B']);
    });

    test('shows nothing when an accepted option is chosen in place of the one correct one', async () => {
      const single = choiceItem(['A'], ['A=1', 'B=1']);
      expect(answers(await finish(single, ['B']), CHOICE)).toEqual([]);
      expect(answers(await finish(single, ['C']), CHOICE)).toEqual(['RESPONSE=A']);
    });

    test('counts a repeated option once, so it does not hide a correct option still needed', async () => {
      expect(answers(await finish(anyTwo, ['A', 'A']), CHOICE)).toEqual(['RESPONSE=B']);
    });

    test('shows the unchosen correct options without a mapping', async () => {
      expect(answers(await finish(choiceItem(['A', 'B']), ['A', 'C']), CHOICE)).toEqual(['RESPONSE=B']);
    });

    test('works the same for hottext', async () => {
      const hottext = choiceItem(['A', 'B'], ['A=1', 'B=1', 'C=1'], 'hottext');
      expect(answers(await finish(hottext, ['A', 'C']), 'qti-hottext-interaction')).toEqual([]);
      expect(answers(await finish(hottext, ['C']), 'qti-hottext-interaction')).toEqual(['RESPONSE=A']);
    });
  });
});
