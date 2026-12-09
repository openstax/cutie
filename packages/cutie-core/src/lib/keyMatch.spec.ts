/* spell-checker: ignore hypoglycemia hyperglycemia hydrogn hottext hottexts */
import { DOMParser } from '@xmldom/xmldom';
import { describe, expect, test } from 'vitest';
import { beginAttempt, renderPreview, submitResponse } from '../index.js';
import type { DeliveryOptions } from '../types.js';

const wrap = (declarations: string, body: string, scoring = '') => `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="key-match" title="Key match"
  adaptive="false" time-dependent="false">
  ${declarations}
  <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float">
    <qti-default-value><qti-value>0</qti-value></qti-default-value>
  </qti-outcome-declaration>
  <qti-item-body>${body}</qti-item-body>
  <qti-response-processing>
    ${scoring}
  </qti-response-processing>
</qti-assessment-item>`;

const mapScore = (identifier = 'RESPONSE') => `
  <qti-set-outcome-value identifier="SCORE"><qti-map-response identifier="${identifier}"/></qti-set-outcome-value>`;

const textEntryItem = wrap(
  `<qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string">
    <qti-correct-response><qti-value>hydrogen</qti-value></qti-correct-response>
    <qti-mapping default-value="0">
      <qti-map-entry map-key="hydrogen" mapped-value="1"/>
      <qti-map-entry map-key="H" mapped-value="1" case-sensitive="true"/>
      <qti-map-entry map-key="hydrogn" mapped-value="0.5"/>
    </qti-mapping>
  </qti-response-declaration>`,
  '<p>Two atoms of <qti-text-entry-interaction response-identifier="RESPONSE"/>.</p>',
  mapScore(),
);

/* The NCLEX drag-and-drop rationale triad: the cause maps to 2, each effect to 1 in either effect gap */
const triadItem = wrap(
  `<qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="directedPair">
    <qti-correct-response>
      <qti-value>hypoglycemia G1</qti-value>
      <qti-value>glucose G2</qti-value>
      <qti-value>tremors G3</qti-value>
    </qti-correct-response>
    <qti-mapping default-value="0">
      <qti-map-entry map-key="hypoglycemia G1" mapped-value="2"/>
      <qti-map-entry map-key="glucose G2" mapped-value="1"/>
      <qti-map-entry map-key="glucose G3" mapped-value="1"/>
      <qti-map-entry map-key="tremors G2" mapped-value="1"/>
      <qti-map-entry map-key="tremors G3" mapped-value="1"/>
    </qti-mapping>
  </qti-response-declaration>`,
  `<qti-gap-match-interaction response-identifier="RESPONSE">
    <qti-gap-text identifier="hypoglycemia" match-max="1">hypoglycemia</qti-gap-text>
    <qti-gap-text identifier="hyperglycemia" match-max="1">hyperglycemia</qti-gap-text>
    <qti-gap-text identifier="glucose" match-max="1">glucose</qti-gap-text>
    <qti-gap-text identifier="tremors" match-max="1">tremors</qti-gap-text>
    <p><qti-gap identifier="G1"/> as evidenced by <qti-gap identifier="G2"/> and <qti-gap identifier="G3"/>.</p>
  </qti-gap-match-interaction>`,
  mapScore(),
);

const choiceItem = wrap(
  `<qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier">
    <qti-correct-response><qti-value>A</qti-value><qti-value>B</qti-value></qti-correct-response>
    <qti-mapping default-value="0">
      <qti-map-entry map-key="A" mapped-value="1"/>
      <qti-map-entry map-key="B" mapped-value="1"/>
      <qti-map-entry map-key="C" mapped-value="-1"/>
    </qti-mapping>
  </qti-response-declaration>`,
  `<qti-choice-interaction response-identifier="RESPONSE" max-choices="0">
    <qti-simple-choice identifier="A">A</qti-simple-choice>
    <qti-simple-choice identifier="B">B</qti-simple-choice>
    <qti-simple-choice identifier="C">C</qti-simple-choice>
  </qti-choice-interaction>`,
  mapScore(),
);

const finished: DeliveryOptions = { showEvaluation: 'correctResponse', maxTries: 1 };

async function finish(itemXml: string, response: unknown, options: DeliveryOptions = finished): Promise<Document> {
  const begun = await beginAttempt(itemXml, undefined, options);
  const result = await submitResponse({ RESPONSE: response }, begun.state, itemXml);
  return new DOMParser().parseFromString(result.template, 'text/xml') as unknown as Document;
}

/**
 * Each stamped holder: its identifier when the stamp credits its own value
 * (an empty stamp), else "identifier=values" for the values it lists
 */
const marked = (doc: Document, tag: string): string[] =>
  Array.from(doc.getElementsByTagName(tag))
    .filter((element) => element.hasAttribute('data-cutie-key-match'))
    .map((element) => {
      const id = element.getAttribute('identifier') || element.getAttribute('response-identifier');
      const values = element.getAttribute('data-cutie-key-match');
      return values ? `${id}=${values}` : `${id}`;
    });

describe('markKeyMatches', () => {
  test('marks a text entry whose value hits a case-insensitive map entry in another case', async () => {
    const doc = await finish(textEntryItem, 'Hydrogen');
    expect(marked(doc, 'qti-text-entry-interaction')).toEqual(['RESPONSE']);
  });

  test('marks a text entry\'s correct value, as scoring compares it', async () => {
    const doc = await finish(textEntryItem, 'hydrogen');
    expect(marked(doc, 'qti-text-entry-interaction')).toEqual(['RESPONSE']);
  });

  test('compares a correct value as core does, by base type', async () => {
    const integerItem = wrap(
      `<qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="integer">
        <qti-correct-response><qti-value>3</qti-value></qti-correct-response>
      </qti-response-declaration>`,
      '<p>Count: <qti-text-entry-interaction response-identifier="RESPONSE"/></p>',
    );
    // Core reads "3.7" as the integer 3, as response processing would
    expect(marked(await finish(integerItem, '3.7'), 'qti-text-entry-interaction')).toEqual(['RESPONSE']);
    expect(marked(await finish(integerItem, '4'), 'qti-text-entry-interaction')).toEqual([]);
  });

  test('compares the stored value exactly as scoring does: no trimming of its own', async () => {
    const stringItem = wrap(
      `<qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string">
        <qti-correct-response><qti-value>3</qti-value></qti-correct-response>
      </qti-response-declaration>`,
      '<p>Count: <qti-text-entry-interaction response-identifier="RESPONSE"/></p>',
    );
    // Scoring compares " 3 " as written and gives it nothing, so no stamp
    expect(marked(await finish(stringItem, ' 3 '), 'qti-text-entry-interaction')).toEqual([]);
    expect(marked(await finish(stringItem, '3'), 'qti-text-entry-interaction')).toEqual(['RESPONSE']);
  });

  test('marks an option\'s correct value, as any other credited value', async () => {
    expect(marked(await finish(choiceItem, ['A']), 'qti-simple-choice')).toEqual(['A']);
  });

  test('marks a case-sensitive entry only in its own case', async () => {
    expect(marked(await finish(textEntryItem, 'H'), 'qti-text-entry-interaction')).toEqual(['RESPONSE']);
    expect(marked(await finish(textEntryItem, 'h'), 'qti-text-entry-interaction')).toEqual([]);
  });

  test('does not mark a value that hits an entry worth less than the key value', async () => {
    expect(marked(await finish(textEntryItem, 'hydrogn'), 'qti-text-entry-interaction')).toEqual([]);
  });

  test('does not mark a value that misses every entry', async () => {
    expect(marked(await finish(textEntryItem, 'helium'), 'qti-text-entry-interaction')).toEqual([]);
  });

  test('judges each gap on its own: effects swapped between the effect gaps are accepted', async () => {
    const doc = await finish(triadItem, ['hypoglycemia G1', 'tremors G2', 'glucose G3']);
    expect(marked(doc, 'qti-gap')).toEqual(['G1', 'G2', 'G3']);
  });

  test('marks the effects but not a wrong cause, whatever response processing makes of the score', async () => {
    const doc = await finish(triadItem, ['hyperglycemia G1', 'glucose G2', 'tremors G3']);
    expect(marked(doc, 'qti-gap')).toEqual(['G2', 'G3']);
  });

  test('marks choices that hit a positive entry, not those mapped below the key value', async () => {
    const doc = await finish(choiceItem, ['A', 'C']);
    expect(marked(doc, 'qti-simple-choice')).toEqual(['A']);
  });

  test('marks only correct values without a mapping', async () => {
    const item = textEntryItem.replace(/<qti-mapping[\s\S]*?<\/qti-mapping>/, '')
      .replace(mapScore(), '<qti-response-condition><qti-response-if><qti-match><qti-variable identifier="RESPONSE"/><qti-correct identifier="RESPONSE"/></qti-match><qti-set-outcome-value identifier="SCORE"><qti-base-value base-type="float">1</qti-base-value></qti-set-outcome-value></qti-response-if></qti-response-condition>');
    expect(marked(await finish(item, 'hydrogen'), 'qti-text-entry-interaction')).toEqual(['RESPONSE']);
    expect(marked(await finish(item, 'Hydrogen'), 'qti-text-entry-interaction')).toEqual([]);
  });

  test('stamps nothing unless the correct response is shown', async () => {
    const correctness = await finish(textEntryItem, 'Hydrogen', { showEvaluation: 'correctness', maxTries: 1 });
    expect(marked(correctness, 'qti-text-entry-interaction')).toEqual([]);
  });

  test('stamps nothing on a fresh try', async () => {
    const retry = await finish(textEntryItem, 'hydrogn', { showEvaluation: 'correctResponse', maxTries: 2 });
    expect(marked(retry, 'qti-text-entry-interaction')).toEqual([]);
    expect(retry.getElementsByTagName('qti-correct-response')).toHaveLength(0);
  });

  test('stamps nothing in a preview', async () => {
    const preview = await renderPreview(textEntryItem);
    const doc = new DOMParser().parseFromString(preview, 'text/xml');
    expect(doc.getElementsByTagName('qti-correct-response').length).toBeGreaterThan(0);
    expect(marked(doc as unknown as Document, 'qti-text-entry-interaction')).toEqual([]);
  });

  test('strips an authored copy of the mark', async () => {
    const authored = textEntryItem.replace(
      '<qti-text-entry-interaction response-identifier="RESPONSE"/>',
      '<qti-text-entry-interaction response-identifier="RESPONSE" data-cutie-key-match=""/>',
    );
    const begun = await beginAttempt(authored, undefined, finished);
    expect(begun.template).not.toContain('data-cutie-key-match');
    expect(marked(await finish(authored, 'helium'), 'qti-text-entry-interaction')).toEqual([]);
  });

  test('never sends mapped values', async () => {
    const doc = await finish(textEntryItem, 'Hydrogen');
    expect(doc.getElementsByTagName('qti-mapping')).toHaveLength(0);
  });

  describe('weighted keys: "accepted" never claims less than the best correct value', () => {
    const declaration = (cardinality: string, baseType: string, correct: string[], entries: Record<string, number>, defaultValue = 0) => `
      <qti-response-declaration identifier="RESPONSE" cardinality="${cardinality}" base-type="${baseType}">
        <qti-correct-response>${correct.map((v) => `<qti-value>${v}</qti-value>`).join('')}</qti-correct-response>
        <qti-mapping default-value="${defaultValue}">
          ${Object.entries(entries).map(([key, value]) => `<qti-map-entry map-key="${key}" mapped-value="${value}"/>`).join('')}
        </qti-mapping>
      </qti-response-declaration>`;
    const choices = `<qti-choice-interaction response-identifier="RESPONSE" max-choices="0">
      ${['A', 'B', 'C', 'D'].map((id) => `<qti-simple-choice identifier="${id}">${id}</qti-simple-choice>`).join('')}
    </qti-choice-interaction>`;
    const gaps = `<qti-gap-match-interaction response-identifier="RESPONSE">
      ${['X', 'Y', 'Z'].map((id) => `<qti-gap-text identifier="${id}" match-max="1">${id}</qti-gap-text>`).join('')}
      <p><qti-gap identifier="G1"/> and <qti-gap identifier="G2"/></p>
    </qti-gap-match-interaction>`;

    test('a half-credit distractor is not accepted', async () => {
      const item = wrap(declaration('multiple', 'identifier', ['A', 'B'], { A: 1, B: 1, D: 0.5 }), choices, mapScore());
      expect(marked(await finish(item, ['A', 'D']), 'qti-simple-choice')).toEqual(['A']);
    });

    test('a weaker alternative for one gap is not accepted, an equal one is', async () => {
      const item = wrap(
        declaration('multiple', 'directedPair', ['X G1', 'Y G2'], { 'X G1': 2, 'Z G1': 1, 'Y G2': 1, 'Z G2': 1 }),
        gaps,
        mapScore(),
      );
      // Z in G1 earns 1 of the 2 X earns there; Z in G2 earns what Y earns there
      expect(marked(await finish(item, ['Z G1', 'Y G2']), 'qti-gap')).toEqual(['G2']);
      expect(marked(await finish(item, ['X G1', 'Z G2']), 'qti-gap')).toEqual(['G1', 'G2']);
    });

    test('with weighted correct values, a value worth less than the best one is not accepted', async () => {
      const item = wrap(declaration('multiple', 'identifier', ['A', 'B'], { A: 2, B: 1, C: 1 }), choices, mapScore());
      // C earns what B earns, but less than A: the key value is the best correct value's
      expect(marked(await finish(item, ['A', 'B', 'C']), 'qti-simple-choice')).toEqual(['A', 'B']);
    });

    test('accepts nothing when the correct values map to nothing positive', async () => {
      const item = wrap(declaration('multiple', 'identifier', ['A'], { A: 0, B: 0 }), choices, mapScore());
      // A is still correct
      expect(marked(await finish(item, ['A', 'B']), 'qti-simple-choice')).toEqual(['A']);
    });

    test('accepts nothing when the correct value, missing from the mapping, maps to a default of 0', async () => {
      const item = wrap(declaration('multiple', 'identifier', ['A'], { B: 1 }), choices, mapScore());
      expect(marked(await finish(item, ['B']), 'qti-simple-choice')).toEqual([]);
    });

    test('never counts the default value as a match, even a positive one', async () => {
      const item = wrap(declaration('multiple', 'identifier', ['A'], { A: 1 }, 1), choices, mapScore());
      expect(marked(await finish(item, ['A', 'C']), 'qti-simple-choice')).toEqual(['A']);
    });

    test('counts a correct value missing from the mapping at the default value', async () => {
      // A maps to the default 1 (it hits no entry), so the key value is 1, not
      // B's 0.5: C, worth 0.5, is not accepted
      const item = wrap(declaration('multiple', 'identifier', ['A', 'B'], { B: 0.5, C: 0.5 }, 1), choices, mapScore());
      expect(marked(await finish(item, ['A', 'C']), 'qti-simple-choice')).toEqual(['A']);
      // and a value worth the key value is
      const equal = wrap(declaration('multiple', 'identifier', ['A', 'B'], { B: 0.5, C: 1 }, 1), choices, mapScore());
      expect(marked(await finish(equal, ['C']), 'qti-simple-choice')).toEqual(['C']);
    });
  });

  describe('match interaction: each target lists the sources credited there', () => {
    /* S1 and S2 go in T1 or T2, either way round; S3 belongs nowhere */
    const matchItem = (mapping = true, targetMatchMax = '1') => wrap(
      `<qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="directedPair">
        <qti-correct-response><qti-value>S1 T1</qti-value><qti-value>S2 T2</qti-value></qti-correct-response>
        ${mapping ? `<qti-mapping default-value="0">
          <qti-map-entry map-key="S1 T1" mapped-value="1"/><qti-map-entry map-key="S2 T1" mapped-value="1"/>
          <qti-map-entry map-key="S1 T2" mapped-value="1"/><qti-map-entry map-key="S2 T2" mapped-value="1"/>
        </qti-mapping>` : ''}
      </qti-response-declaration>`,
      `<qti-match-interaction response-identifier="RESPONSE" max-associations="0">
        <qti-simple-match-set>
          ${['S1', 'S2', 'S3'].map((id) => `<qti-simple-associable-choice identifier="${id}" match-max="1">${id}</qti-simple-associable-choice>`).join('')}
        </qti-simple-match-set>
        <qti-simple-match-set>
          ${['T1', 'T2'].map((id) => `<qti-simple-associable-choice identifier="${id}" match-max="${targetMatchMax}">${id}</qti-simple-associable-choice>`).join('')}
        </qti-simple-match-set>
      </qti-match-interaction>`,
      mapping ? mapScore() : '',
    );

    test('lists correct and accepted sources on their target', async () => {
      expect(marked(await finish(matchItem(), ['S2 T1', 'S1 T2']), 'qti-simple-associable-choice')).toEqual(['T1=S2', 'T2=S1']);
      expect(marked(await finish(matchItem(), ['S1 T1', 'S3 T2']), 'qti-simple-associable-choice')).toEqual(['T1=S1']);
    });

    test('lists every credited source a target holds, and none it does not', async () => {
      const doc = await finish(matchItem(true, '0'), ['S1 T1', 'S2 T1', 'S3 T1']);
      expect(marked(doc, 'qti-simple-associable-choice')).toEqual(['T1=S1 S2']);
    });

    test('judges a pair against the correct pairs for its own target only', async () => {
      const item = matchItem().replace('<qti-map-entry map-key="S2 T1" mapped-value="1"/>', '<qti-map-entry map-key="S2 T1" mapped-value="0.5"/>');
      // S2 in T1 earns less than S1 earns there, though as much as S2 earns in T2
      expect(marked(await finish(item, ['S2 T1']), 'qti-simple-associable-choice')).toEqual([]);
    });

    test('lists only correct pairs without a mapping', async () => {
      expect(marked(await finish(matchItem(false), ['S2 T1', 'S2 T2']), 'qti-simple-associable-choice')).toEqual(['T2=S2']);
    });

    test('marks no source', async () => {
      const doc = await finish(matchItem(), ['S2 T1']);
      expect(marked(doc, 'qti-simple-associable-choice').filter((stamp) => stamp.startsWith('S'))).toEqual([]);
    });
  });

  describe('holders', () => {
    test('stamps an inline choice interaction', async () => {
      const item = wrap(
        `<qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier">
          <qti-correct-response><qti-value>A</qti-value></qti-correct-response>
          <qti-mapping default-value="0"><qti-map-entry map-key="A" mapped-value="1"/><qti-map-entry map-key="B" mapped-value="1"/></qti-mapping>
        </qti-response-declaration>`,
        `<p>Pick <qti-inline-choice-interaction response-identifier="RESPONSE">
          <qti-inline-choice identifier="A">A</qti-inline-choice><qti-inline-choice identifier="B">B</qti-inline-choice>
        </qti-inline-choice-interaction>.</p>`,
        mapScore(),
      );
      expect(marked(await finish(item, 'B'), 'qti-inline-choice-interaction')).toEqual(['RESPONSE']);
    });

    test('stamps hottexts by identifier', async () => {
      const item = wrap(
        `<qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier">
          <qti-correct-response><qti-value>H1</qti-value></qti-correct-response>
          <qti-mapping default-value="0"><qti-map-entry map-key="H1" mapped-value="1"/><qti-map-entry map-key="H2" mapped-value="1"/><qti-map-entry map-key="H3" mapped-value="-1"/></qti-mapping>
        </qti-response-declaration>`,
        `<qti-hottext-interaction response-identifier="RESPONSE" max-choices="0"><p>
          <qti-hottext identifier="H1">one</qti-hottext> <qti-hottext identifier="H2">two</qti-hottext> <qti-hottext identifier="H3">three</qti-hottext>
        </p></qti-hottext-interaction>`,
        mapScore(),
      );
      expect(marked(await finish(item, ['H2', 'H3']), 'qti-hottext')).toEqual(['H2']);
    });

    test('strips authored copies on choices, gaps and hottexts', async () => {
      // Without a mapping core stamps only correct values, so a mark left on a
      // wrong one would be the authored copy
      const unmapped = (item: string) => item.replace(/<qti-mapping[\s\S]*?<\/qti-mapping>/, '');
      const authoredChoice = unmapped(choiceItem)
        .replace('<qti-simple-choice identifier="C">', '<qti-simple-choice identifier="C" data-cutie-key-match="">');
      expect(marked(await finish(authoredChoice, ['C']), 'qti-simple-choice')).toEqual([]);
      const authoredGap = unmapped(triadItem)
        .replace('<qti-gap identifier="G1"/>', '<qti-gap identifier="G1" data-cutie-key-match=""/>');
      expect(marked(await finish(authoredGap, ['hyperglycemia G1']), 'qti-gap')).toEqual([]);
      const hottextItem = wrap(
        `<qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="identifier">
          <qti-correct-response><qti-value>H1</qti-value></qti-correct-response>
        </qti-response-declaration>`,
        `<qti-hottext-interaction response-identifier="RESPONSE" max-choices="0"><p>
          <qti-hottext identifier="H1">one</qti-hottext> <qti-hottext identifier="H2" data-cutie-key-match="">two</qti-hottext>
        </p></qti-hottext-interaction>`,
      );
      expect(marked(await finish(hottextItem, ['H2']), 'qti-hottext')).toEqual([]);
    });
  });
});
