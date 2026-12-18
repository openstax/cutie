import { beginAttempt, submitResponse, type TypedValue } from '@openstax/cutie-core';
import { describe, expect, it } from 'vitest';
import { xmlNodeToDom } from '../serialization/xmlNode.js';
import { parseXmlToSlate } from '../serialization/xmlToSlate.js';
import type { DocumentMetadata, ResponseProcessingConfig, XmlNode } from '../types.js';
import { ITEM_COMPLETED_FEEDBACK_ID } from './feedbackIdentifiers.js';
import { generateResponseProcessingXml } from './responseProcessingGenerator.js';

const QTI_NAMESPACE = 'http://www.imsglobal.org/xsd/imsqtiasi_v3p0';

const responseDeclaration: XmlNode = {
  tagName: 'qti-response-declaration',
  attributes: { identifier: 'RESPONSE', cardinality: 'single', 'base-type': 'identifier' },
  children: [],
};

/**
 * Classify an item's response processing as the editor does on load
 */
function classify(doc: Document): ResponseProcessingConfig {
  const [metadata] = parseXmlToSlate(new XMLSerializer().serializeToString(doc));
  return (metadata as DocumentMetadata).responseProcessing;
}

/**
 * An item body with an interaction bound to each response, of a kind the
 * editor passes through
 */
function itemBody(doc: Document, responseIdentifiers: string[], feedbackIdentifiers: string[] = []): Element {
  const body = doc.createElementNS(QTI_NAMESPACE, 'qti-item-body');
  for (const identifier of responseIdentifiers) {
    const interaction = doc.createElementNS(QTI_NAMESPACE, 'qti-graphic-gap-match-interaction');
    interaction.setAttribute('response-identifier', identifier);
    body.appendChild(interaction);
  }
  for (const identifier of feedbackIdentifiers) {
    const feedback = doc.createElementNS(QTI_NAMESPACE, 'qti-feedback-block');
    feedback.setAttribute('outcome-identifier', 'FEEDBACK');
    feedback.setAttribute('identifier', identifier);
    feedback.setAttribute('show-hide', 'show');
    feedback.appendChild(doc.createElementNS(QTI_NAMESPACE, 'p')).textContent = 'Feedback';
    body.appendChild(feedback);
  }
  return body;
}

/**
 * Generate response processing for a single RESPONSE interaction inside a QTI document
 */
function generate(mode: 'allCorrect' | 'sumScores', feedbackIdentifiersUsed: string[]): Document {
  const doc = document.implementation.createDocument(QTI_NAMESPACE, 'qti-assessment-item', null);
  doc.documentElement.appendChild(xmlNodeToDom(responseDeclaration, doc));
  doc.documentElement.appendChild(itemBody(doc, ['RESPONSE'], feedbackIdentifiersUsed));
  const { responseProcessing } = generateResponseProcessingXml(
    { mode },
    ['RESPONSE'],
    doc,
    new Set(feedbackIdentifiersUsed)
  );
  doc.documentElement.appendChild(responseProcessing!);
  return doc;
}

describe('responseProcessingGenerator', () => {
  describe('item-level feedback', () => {
    it.each(['allCorrect', 'sumScores'] as const)(
      'should add ITEM_completed unconditionally, last, in %s mode',
      (mode) => {
        const doc = generate(mode, ['RESPONSE_correct', ITEM_COMPLETED_FEEDBACK_ID]);
        const lastRule = doc.querySelector('qti-response-processing')!.lastElementChild!;

        expect(lastRule.tagName).toBe('qti-set-outcome-value');
        expect(lastRule.getAttribute('identifier')).toBe('FEEDBACK');
        expect(lastRule.querySelector('qti-base-value')!.textContent).toBe(ITEM_COMPLETED_FEEDBACK_ID);
      }
    );

    it.each(['allCorrect', 'sumScores'] as const)(
      'should round-trip through the classifier in %s mode',
      (mode) => {
        const doc = generate(mode, [ITEM_COMPLETED_FEEDBACK_ID]);
        expect(classify(doc).mode).toBe(mode);
      }
    );
  });

  describe('custom', () => {
    it('should keep custom response processing without interactions the editor knows', () => {
      const doc = document.implementation.createDocument(QTI_NAMESPACE, 'qti-assessment-item', null);
      const customXml: XmlNode = {
        tagName: 'qti-response-processing',
        attributes: { template: 'https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/map_response_point.xml' },
        children: [],
      };
      const { responseProcessing } = generateResponseProcessingXml({ mode: 'custom', customXml }, [], doc);

      expect(responseProcessing?.getAttribute('template')).toMatch(/map_response_point/);
    });
  });

  describe('sumScores score offset, maximum score and floor', () => {
    // A response whose correct value maps to mappedValue
    const mapped = (
      identifier: string,
      mappedValue: string,
      mappingAttributes: Record<string, string> = {},
      cardinality = 'single',
      mapKey = 'correct'
    ): XmlNode => ({
      tagName: 'qti-response-declaration',
      attributes: { identifier, cardinality, 'base-type': 'identifier' },
      children: [{
        tagName: 'qti-mapping',
        attributes: { 'default-value': '0', ...mappingAttributes },
        children: [{
          tagName: 'qti-map-entry',
          attributes: { 'map-key': mapKey, 'mapped-value': mappedValue },
          children: [],
        }],
      }],
    });

    /**
     * Generate response processing into an item with the responses declared
     */
    const generateSumScores = (config: ResponseProcessingConfig, declarations: XmlNode[]) => {
      const doc = document.implementation.createDocument(QTI_NAMESPACE, 'qti-assessment-item', null);
      for (const declaration of declarations) {
        doc.documentElement.appendChild(xmlNodeToDom(declaration, doc));
      }
      doc.documentElement.appendChild(itemBody(doc, declarations.map((declaration) => declaration.attributes.identifier)));
      const generated = generateResponseProcessingXml(
        config,
        declarations.map((declaration) => declaration.attributes.identifier),
        doc
      );
      doc.documentElement.appendChild(generated.responseProcessing!);
      const expression = doc.querySelector('qti-set-outcome-value[identifier="SCORE"]')?.firstElementChild ?? null;
      return { doc, generated, expression };
    };
    // A cause worth 2 points and two effects worth 1
    const triad = [mapped('A', '2'), mapped('B', '1'), mapped('C', '1')];

    it('should add a negative offset to the sum and floor it at 0', () => {
      const { expression } = generateSumScores({ mode: 'sumScores', scoreOffset: -2 }, triad);

      expect(expression!.tagName).toBe('qti-max');
      const [floor, sum] = Array.from(expression!.children);
      expect(floor.tagName).toBe('qti-base-value');
      expect(floor.textContent).toBe('0');
      expect(sum.tagName).toBe('qti-sum');
      expect(Array.from(sum.children).map((child) => child.tagName)).toEqual([
        'qti-base-value', 'qti-map-response', 'qti-map-response', 'qti-map-response',
      ]);
      expect(sum.firstElementChild!.textContent).toBe('-2');
    });

    it('should calculate the maximum score without a qti-min', () => {
      const { generated, expression } = generateSumScores({ mode: 'sumScores', scoreOffset: -2 }, triad);

      expect(generated.calculatedMaximumScore).toBe(2);
      expect(generated.declaredMaximumScore).toEqual({ value: 2 });
      expect(expression!.querySelector('qti-min')).toBeNull();
    });

    it('should cap the score at a maximum score set by the author', () => {
      const { generated, expression } = generateSumScores({ mode: 'sumScores', scoreOffset: -2, maximumScore: 1 }, triad);

      expect(generated.calculatedMaximumScore).toBe(2);
      expect(generated.declaredMaximumScore).toEqual({ value: 1 });
      const min = expression!.querySelector(':scope > qti-min')!;
      expect(min.firstElementChild!.textContent).toBe('1');
      expect(min.lastElementChild!.tagName).toBe('qti-sum');
    });

    it.each([
      ['a negative mapped value', [mapped('A', '2'), mapped('B', '-1')], true],
      ['a negative default value', [mapped('A', '2'), mapped('B', '1', { 'default-value': '-1' })], true],
      ['a single response with negative values and a lower-bound of 0', [mapped('A', '2', { 'default-value': '-1', 'lower-bound': '0' })], true],
      ['multiple responses with negative values and a lower-bound of 0', [mapped('A', '2', { 'default-value': '-1', 'lower-bound': '0' }, 'multiple')], false],
      ['no negative values', [mapped('A', '2'), mapped('B', '1')], false],
    ] as const)('should floor the score at 0 only when it could be negative: %s', (_name, declarations, floored) => {
      const { expression } = generateSumScores({ mode: 'sumScores' }, [...declarations]);
      expect(expression!.tagName === 'qti-max').toBe(floored);
    });

    it('should leave the maximum unknown when it cannot be calculated', () => {
      // A pairing response: its maximum depends on the interaction, so isn't calculated
      const pairs: XmlNode = {
        ...mapped('A', '1', {}, 'multiple', 'C1 G1'),
        attributes: { identifier: 'A', cardinality: 'multiple', 'base-type': 'directedPair' },
      };
      const { generated } = generateSumScores({ mode: 'sumScores', scoreOffset: 1 }, [pairs]);

      expect(generated.calculatedMaximumScore).toBeNull();
      expect(generated.declaredMaximumScore).toEqual({ value: null });
    });

    it('should floor the score at 0 under a negative maximum score', () => {
      const { generated, expression } = generateSumScores({ mode: 'sumScores', maximumScore: -1 }, [mapped('A', '2'), mapped('B', '1')]);

      expect(expression!.tagName).toBe('qti-max');
      expect(generated.declaredMaximumScore).toEqual({ value: 0 });
    });

    it('should leave the maximum unknown without interactions', () => {
      const doc = document.implementation.createDocument(QTI_NAMESPACE, 'qti-assessment-item', null);
      for (const mode of ['sumScores', 'allCorrect'] as const) {
        const generated = generateResponseProcessingXml({ mode, maximumScore: 3 }, [], doc);
        expect(generated.declaredMaximumScore).toEqual({ value: null });
      }
    });

    it('should not use the map_response template when an offset, maximum or floor is needed', () => {
      for (const [config, declaration] of [
        [{ mode: 'sumScores', scoreOffset: 1 }, mapped('RESPONSE', '1')],
        [{ mode: 'sumScores', maximumScore: 1 }, mapped('RESPONSE', '1')],
        [{ mode: 'sumScores' }, mapped('RESPONSE', '1', { 'default-value': '-1' })],
      ] as const) {
        const { doc } = generateSumScores(config, [declaration]);
        const responseProcessing = doc.querySelector('qti-response-processing')!;

        expect(responseProcessing.hasAttribute('template')).toBe(false);
        expect(responseProcessing.querySelector('qti-sum')).not.toBeNull();
      }
    });

    it('should calculate the maximum score for the map_response template', () => {
      const { doc, generated } = generateSumScores({ mode: 'sumScores' }, [mapped('RESPONSE', '1')]);

      expect(doc.querySelector('qti-response-processing')!.getAttribute('template')).toMatch(/map_response/);
      expect(generated.calculatedMaximumScore).toBe(1);
      expect(generated.declaredMaximumScore).toEqual({ value: 1 });
    });

    it('should give allCorrect a maximum score of 1', () => {
      expect(generateSumScores({ mode: 'allCorrect' }, triad).generated.declaredMaximumScore).toEqual({ value: 1 });
    });

    it('should round away floating point noise in the calculated maximum', () => {
      const { generated } = generateSumScores({ mode: 'sumScores' }, [mapped('A', '0.1'), mapped('B', '0.2')]);

      expect(generated.calculatedMaximumScore).toBe(0.3);
      expect(generated.declaredMaximumScore).toEqual({ value: 0.3 });
    });

    it.each(['INF', '2abc', '1e308'])('should leave the maximum unknown when a mapped value of %s makes it not finite', (mappedValue) => {
      const { generated } = generateSumScores({ mode: 'sumScores' }, [mapped('A', mappedValue), mapped('B', '1e308')]);

      expect(generated.calculatedMaximumScore).toBeNull();
      expect(generated.declaredMaximumScore).toEqual({ value: null });
    });

    it('should not set SCORE without responses', () => {
      const doc = document.implementation.createDocument(QTI_NAMESPACE, 'qti-assessment-item', null);
      const generated = generateResponseProcessingXml(
        { mode: 'sumScores', scoreOffset: 1 },
        [],
        doc,
        new Set([ITEM_COMPLETED_FEEDBACK_ID])
      );

      expect(generated.responseProcessing!.querySelector('qti-set-outcome-value[identifier="SCORE"]')).toBeNull();
      expect(generated.declaredMaximumScore).toEqual({ value: null });
    });

    it('should leave out a zero offset', () => {
      const { doc } = generateSumScores({ mode: 'sumScores', scoreOffset: 0 }, triad);
      expect(doc.querySelector('qti-sum > qti-base-value')).toBeNull();
    });

    it.each([
      { mode: 'sumScores', scoreOffset: -2 },
      { mode: 'sumScores', scoreOffset: -2, maximumScore: 1 },
      { mode: 'sumScores', scoreOffset: 1.5 },
      { mode: 'sumScores', maximumScore: 5 },
    ] as const)('should round-trip %o through the classifier', (config) => {
      const { doc } = generateSumScores(config, triad);
      expect(classify(doc)).toEqual(config);
    });
  });

  describe('mapped full credit', () => {
    /** Three choices, each worth 1, at most maxChoices of them selected */
    const choiceItem = (maxChoices: string, correct: string[], cardinality = 'multiple') => ({
      declaration: `
        <qti-response-declaration identifier="RESPONSE" cardinality="${cardinality}" base-type="identifier">
          ${correct.length ? `<qti-correct-response>${correct.map((value) => `<qti-value>${value}</qti-value>`).join('')}</qti-correct-response>` : ''}
          <qti-mapping default-value="0">
            <qti-map-entry map-key="A" mapped-value="1"/>
            <qti-map-entry map-key="B" mapped-value="1"/>
            <qti-map-entry map-key="C" mapped-value="1"/>
          </qti-mapping>
        </qti-response-declaration>`,
      interaction: `
        <qti-choice-interaction response-identifier="RESPONSE" max-choices="${maxChoices}">
          <qti-simple-choice identifier="A">A</qti-simple-choice>
          <qti-simple-choice identifier="B">B</qti-simple-choice>
          <qti-simple-choice identifier="C">C</qti-simple-choice>
        </qti-choice-interaction>`,
    });

    /** A gap match whose positive pairs can't all be placed at once: C also earns full credit in G2 */
    const gapMatchItem = {
      declaration: `
        <qti-response-declaration identifier="RESPONSE" cardinality="multiple" base-type="directedPair">
          <qti-correct-response><qti-value>A G1</qti-value><qti-value>B G2</qti-value></qti-correct-response>
          <qti-mapping default-value="0">
            <qti-map-entry map-key="A G1" mapped-value="1"/>
            <qti-map-entry map-key="B G2" mapped-value="1"/>
            <qti-map-entry map-key="C G2" mapped-value="1"/>
          </qti-mapping>
        </qti-response-declaration>`,
      interaction: `
        <qti-gap-match-interaction response-identifier="RESPONSE" max-associations="0">
          <qti-gap-text identifier="A" match-max="1">A</qti-gap-text>
          <qti-gap-text identifier="B" match-max="1">B</qti-gap-text>
          <qti-gap-text identifier="C" match-max="1">C</qti-gap-text>
          <p><qti-gap identifier="G1"/> and <qti-gap identifier="G2"/></p>
        </qti-gap-match-interaction>`,
    };

    /**
     * An item with the given response, its response processing generated in a mode
     */
    function generateItem(
      { declaration, interaction }: { declaration: string; interaction: string },
      mode: 'allCorrect' | 'sumScores',
      feedbackIdentifiers: string[] = []
    ): Document {
      const doc = new DOMParser().parseFromString(`
        <qti-assessment-item xmlns="${QTI_NAMESPACE}" identifier="mapped" title="Mapped" adaptive="false" time-dependent="false">
          ${declaration}
          <qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float"/>
          <qti-outcome-declaration identifier="FEEDBACK" cardinality="multiple" base-type="identifier"/>
          <qti-item-body>
            ${interaction}
            ${feedbackIdentifiers.map((identifier) =>
    `<qti-feedback-block outcome-identifier="FEEDBACK" identifier="${identifier}" show-hide="show"><p>Feedback</p></qti-feedback-block>`).join('')}
          </qti-item-body>
        </qti-assessment-item>`, 'application/xml');
      const { responseProcessing } = generateResponseProcessingXml(
        { mode },
        ['RESPONSE'],
        doc,
        new Set(feedbackIdentifiers)
      );
      doc.documentElement.appendChild(responseProcessing!);
      return doc;
    }

    /** Score a submission through cutie-core, as delivery does */
    async function submit(doc: Document, response: string[]): Promise<{ SCORE: unknown; FEEDBACK: unknown }> {
      const xml = new XMLSerializer().serializeToString(doc);
      const begun = await beginAttempt(xml);
      const typed: TypedValue = response[0].includes(' ')
        ? { list: { directedPair: response.map((pair) => pair.split(' ') as [string, string]) } }
        : { list: { identifier: response } };
      const { SCORE, FEEDBACK } = (await submitResponse({ RESPONSE: typed }, begun.state, xml)).state.variables;
      expect(SCORE).toEqual({ base: { float: expect.any(Number) } });
      return {
        SCORE: 'base' in SCORE && SCORE.base && 'float' in SCORE.base ? SCORE.base.float : null,
        FEEDBACK: FEEDBACK && 'list' in FEEDBACK && FEEDBACK.list && 'identifier' in FEEDBACK.list ? FEEDBACK.list.identifier : null,
      };
    }

    /** The check in the first qti-response-if, as [operator, value] */
    function correctnessCheck(doc: Document): [string, string | null] {
      const check = doc.querySelector('qti-response-processing qti-response-if')!.firstElementChild!;
      return [check.localName, check.querySelector('qti-base-value')?.textContent ?? null];
    }

    it('should give full credit under allCorrect to a full-credit answer limited by max-choices', async () => {
      const doc = generateItem(choiceItem('2', ['A', 'B']), 'allCorrect');

      expect(correctnessCheck(doc)).toEqual(['qti-gte', '2']);
      expect((await submit(doc, ['A', 'B'])).SCORE).toBe(1);
      expect((await submit(doc, ['B', 'C'])).SCORE).toBe(1);
      expect((await submit(doc, ['A'])).SCORE).toBe(0);
      expect(classify(doc).mode).toBe('allCorrect');
    });

    it('should give full credit under allCorrect to a gap match whose positive pairs cannot all be placed', async () => {
      const doc = generateItem(gapMatchItem, 'allCorrect');

      expect(correctnessCheck(doc)).toEqual(['qti-gte', '2']);
      expect((await submit(doc, ['A G1', 'B G2'])).SCORE).toBe(1);
      expect((await submit(doc, ['A G1', 'C G2'])).SCORE).toBe(1);
      expect((await submit(doc, ['A G1'])).SCORE).toBe(0);
    });

    it('should check choice correct feedback against the same full-credit value', async () => {
      const feedback = ['RESPONSE_correct', 'RESPONSE_partial', 'RESPONSE_incorrect'];
      const doc = generateItem(choiceItem('2', ['A', 'B']), 'sumScores', feedback);

      expect(correctnessCheck(doc)).toEqual(['qti-gte', '2']);
      expect((await submit(doc, ['B', 'C'])).FEEDBACK).toEqual(['RESPONSE_correct']);
      expect((await submit(doc, ['A'])).FEEDBACK).toEqual(['RESPONSE_partial']);
      expect(classify(doc).mode).toBe('sumScores');
    });

    it.each(['allCorrect', 'sumScores'] as const)(
      'should show a gap match\'s correct feedback only for full credit, and partial feedback for partial credit, in %s mode',
      async (mode) => {
        const doc = generateItem(gapMatchItem, mode, ['RESPONSE_correct', 'RESPONSE_partial', 'RESPONSE_incorrect']);

        expect((await submit(doc, ['A G1', 'C G2'])).FEEDBACK).toEqual(['RESPONSE_correct']);
        expect((await submit(doc, ['A G1'])).FEEDBACK).toEqual(['RESPONSE_partial']);
        expect((await submit(doc, ['B G1'])).FEEDBACK).toEqual(['RESPONSE_incorrect']);
        expect(classify(doc).mode).toBe(mode);
      }
    );

    it.each([
      ['multiple', 'qti-member'],
      ['single', 'qti-match'],
    ])('should check per-choice feedback for a %s response with %s', (cardinality, operator) => {
      const doc = generateItem(choiceItem(cardinality === 'single' ? '1' : '0', ['A'], cardinality), 'sumScores', ['RESPONSE_choice_B']);
      const condition = doc.querySelector('qti-response-processing > qti-response-condition')!;

      expect(condition.querySelector('qti-response-if')!.firstElementChild!.localName).toBe(operator);
      expect(condition.querySelector('qti-response-if qti-base-value')!.textContent).toBe('B');
    });

    it('should take the full-credit value from the correct response, else the max-choices limit', () => {
      expect(correctnessCheck(generateItem(choiceItem('0', ['A', 'B']), 'allCorrect'))).toEqual(['qti-gte', '2']);
      expect(correctnessCheck(generateItem(choiceItem('0', ['A']), 'allCorrect'))).toEqual(['qti-gte', '1']);
      expect(correctnessCheck(generateItem(choiceItem('2', []), 'allCorrect'))).toEqual(['qti-gte', '2']);
      expect(correctnessCheck(generateItem(choiceItem('0', []), 'allCorrect'))).toEqual(['qti-gte', '3']);
    });
  });
});
