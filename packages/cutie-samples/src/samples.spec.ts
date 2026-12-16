/* spell-checker: ignore parsererror canonicalize enoxaparin */
import { beginAttempt, type ResponseData, submitResponse } from '@openstax/cutie-core';
import { createQtiEditor } from '@openstax/cutie-editor/editor/createQtiEditor';
import { serializeSlateToQti } from '@openstax/cutie-editor/serialization/slateToXml';
import { parseXmlToSlate } from '@openstax/cutie-editor/serialization/xmlToSlate';
import type { DocumentMetadata } from '@openstax/cutie-editor/types';
import { describe, expect, it } from 'vitest';
import type { Sample } from './types.js';
import { samples } from './index.js';

/* responses as text, which typedResponses gives their declared types */
type Submission = Record<string, string | string[]>;

/* one incorrect submission per automatically scored sample */
const incorrectSubmissions: Record<string, Submission> = {
  choice: { RESPONSE: 'choiceC' },
  'choice-multiple': { RESPONSE: ['choiceA', 'choiceC'] },
  'text-entry': { RESPONSE: 'joule' },
  'text-entry-numeric': { RESPONSE: '10' },
  'text-entry-multiple': { RESPONSE: 'hydrogen', RESPONSE_2: 'carbon' },
  'inline-choice': { RESPONSE: 'increases' },
  'inline-choice-multiple': { RESPONSE: 'second', RESPONSE_2: 'netForce' },
  match: { RESPONSE: ['proteins nucleotides', 'nucleicAcids aminoAcids', 'carbohydrates monosaccharides'] },
  'gap-match': { RESPONSE: ['water G1', 'carbonDioxide G2', 'oxygen G3'] },
  formula: { RESPONSE: '2x+3' },
  'nclex-select-all': { RESPONSE: ['choiceD', 'choiceE'] },
  'nclex-select-n': { RESPONSE: ['choiceD', 'choiceE', 'choiceF'] },
  'nclex-grouping': { RESPONSE: ['choiceB'], RESPONSE_2: ['choiceC'], RESPONSE_3: ['choiceB', 'choiceC'] },
  'nclex-matrix-multiple-choice': { RESPONSE: ['pedalPulse followUp', 'bruise followUp', 'urineOutput followUp', 'swelling expected', 'coolFoot expected', 'backPain expected'] },
  'nclex-drop-down-cloze': { RESPONSE: 'giveInsulin', RESPONSE_2: 'proteinSnack', RESPONSE_3: 'oneHour' },
  'nclex-drop-down-rationale': { RESPONSE: 'aspiration', RESPONSE_2: 'rightWeakness' },
  'nclex-drop-down-rationale-triad': { RESPONSE: 'deficientFluid', RESPONSE_2: 'crackles', RESPONSE_3: 'weightGain' },
  'nclex-drop-down-table': { RESPONSE: 'declined', RESPONSE_2: 'noChange', RESPONSE_3: 'improved', RESPONSE_4: 'improved' },
  'nclex-drag-and-drop-cloze': { RESPONSE: ['droplet G1', 'positivePressure G2', 'surgicalMask G3'] },
  'nclex-drag-and-drop-rationale': { RESPONSE: ['bleeding G1', 'whiteCells G2'] },
  'nclex-drag-and-drop-rationale-triad': { RESPONSE: ['hyperglycemia G1', 'glucose G2', 'tremors G3'] },
  'nclex-highlight-passage': { RESPONSE: ['pain', 'leftCalf'] },
  'nclex-highlight-table': { RESPONSE: ['bloodPressure', 'glucose'] },
  'nclex-trend': { RESPONSE: ['choiceE', 'choiceF', 'choiceG'] },
  'nclex-bowtie': { RESPONSE: ['ambulate actions', 'enoxaparin actions', 'sepsis condition', 'bowelSounds parameters', 'temperature parameters'] },
};

/* other responses that earn full credit: mapped text entries with forgiving
 * word forms (case-sensitive symbols), and effects in either order */
const acceptedVariants: Record<string, Submission[]> = {
  'text-entry': [{ RESPONSE: 'Newtons' }, { RESPONSE: 'N' }],
  'text-entry-multiple': [{ RESPONSE: 'Hydrogen', RESPONSE_2: 'OXYGEN' }, { RESPONSE: 'H', RESPONSE_2: 'O' }],
  'nclex-drag-and-drop-rationale-triad': [{ RESPONSE: ['hypoglycemia G1', 'tremors G2', 'glucose G3'] }],
};

/* responses that earn part of the maximum score */
const partialCredit: Record<string, { submission: Submission; raw: number }[]> = {
  /* each group's score is floored at 0 on its own, so a group with more
   * incorrect than correct selections doesn't take points from the others */
  'nclex-grouping': [
    { submission: { RESPONSE: ['choiceA', 'choiceB'], RESPONSE_2: ['choiceA', 'choiceB'], RESPONSE_3: ['choiceB', 'choiceC'] }, raw: 2 },
    { submission: { RESPONSE: ['choiceA'], RESPONSE_2: ['choiceA', 'choiceC'], RESPONSE_3: ['choiceA'] }, raw: 2 },
  ],
  /* each row is scored on its own */
  'nclex-matrix-multiple-choice': [
    { submission: { RESPONSE: ['pedalPulse expected', 'bruise followUp', 'urineOutput expected', 'swelling followUp', 'coolFoot expected', 'backPain followUp'] }, raw: 4 },
  ],
  'nclex-drop-down-rationale-triad': [
    { submission: { RESPONSE: 'excessFluid', RESPONSE_2: 'crackles', RESPONSE_3: 'heartRate' }, raw: 1 },
    { submission: { RESPONSE: 'excessFluid', RESPONSE_2: 'temperature', RESPONSE_3: 'weightGain' }, raw: 1 },
    { submission: { RESPONSE: 'excessFluid', RESPONSE_2: 'temperature', RESPONSE_3: 'heartRate' }, raw: 0 },
  ],
  'nclex-drag-and-drop-rationale-triad': [
    { submission: { RESPONSE: ['hypoglycemia G1', 'glucose G2', 'bloodPressure G3'] }, raw: 1 },
    { submission: { RESPONSE: ['hypoglycemia G1', 'respiratoryRate G2', 'tremors G3'] }, raw: 1 },
    { submission: { RESPONSE: ['hypoglycemia G1', 'respiratoryRate G2', 'mucousMembranes G3'] }, raw: 0 },
  ],
};

const rejectedVariants: Record<string, Submission[]> = {
  'text-entry': [{ RESPONSE: 'n' }],
  'text-entry-multiple': [{ RESPONSE: 'h', RESPONSE_2: 'O' }, { RESPONSE: 'H', RESPONSE_2: 'o' }],
};

const SHUFFLED_INTERACTIONS = [
  'qti-choice-interaction',
  'qti-inline-choice-interaction',
  'qti-match-interaction',
  'qti-gap-match-interaction',
];

const FEEDBACK_ELEMENTS = 'qti-feedback-block, qti-feedback-inline, qti-modal-feedback';

const parse = (xml: string): Document => new DOMParser().parseFromString(xml, 'application/xml');

/* element structure with attribute order and formatting whitespace ignored:
 * whitespace-only text is dropped and text is trimmed only at its parent's
 * edges, so separators between words and inline elements still count */
const canonicalize = (node: Node, depth = 0): string[] => {
  const indent = '  '.repeat(depth);
  if (node.nodeType === Node.TEXT_NODE) {
    let text = (node.textContent ?? '').replace(/\s+/g, ' ');
    if (text.trim() === '') return [];
    if (!node.previousSibling) text = text.trimStart();
    if (!node.nextSibling) text = text.trimEnd();
    return [indent + JSON.stringify(text)];
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return [];
  const element = node as Element;
  const attributes = Array.from(element.attributes)
    .filter(attribute => attribute.name !== 'xmlns')
    .map(attribute => ` ${attribute.name}="${attribute.value}"`)
    .sort()
    .join('');
  return [
    `${indent}<${element.localName}${attributes}>`,
    ...Array.from(element.childNodes).flatMap(child => canonicalize(child, depth + 1)),
  ];
};

/* the editor's load path: parse, normalize, serialize */
const roundTripThroughEditor = (xml: string): string => {
  const editor = createQtiEditor();
  editor.children = parseXmlToSlate(xml);
  editor.normalize({ force: true });
  return serializeSlateToQti(editor.children, xml).xml;
};

const isExternallyScored = (doc: Document): boolean =>
  doc.querySelector('qti-outcome-declaration[identifier="SCORE"]')?.hasAttribute('external-scored') ?? false;

const responseDeclarations = (doc: Document): Element[] =>
  Array.from(doc.querySelectorAll('qti-response-declaration'));

const correctSubmission = (doc: Document): Submission => Object.fromEntries(
  responseDeclarations(doc).map(decl => {
    const values = Array.from(decl.querySelectorAll('qti-correct-response > qti-value'))
      .map(value => value.textContent ?? '');
    return [
      decl.getAttribute('identifier') ?? '',
      decl.getAttribute('cardinality') === 'single' ? values[0] : values,
    ];
  })
);

const feedbackIdentifiers = (root: Document | Element): string[] =>
  Array.from(root.querySelectorAll(FEEDBACK_ELEMENTS))
    .map(element => element.getAttribute('identifier') ?? '');

const typedResponses = (doc: Document, submission: Submission): ResponseData => Object.fromEntries(
  Object.entries(submission).map(([identifier, response]) => {
    const declaration = responseDeclarations(doc).find(decl => decl.getAttribute('identifier') === identifier);
    const baseType = declaration?.getAttribute('base-type') ?? '';
    const typed = (text: string) => {
      if (baseType === 'float' || baseType === 'integer') return Number(text);
      return baseType === 'directedPair' ? text.split(' ') : text;
    };
    return [identifier, Array.isArray(response)
      ? { list: { [baseType]: response.map(typed) } }
      : { base: { [baseType]: typed(response) } }];
  })
) as unknown as ResponseData;

/* sanitized templates only include feedback that is currently shown */
const submitAndListFeedback = async (sample: Sample, submission: Submission) => {
  const { state } = await beginAttempt(sample.item);
  const result = await submitResponse(typedResponses(parse(sample.item), submission), state, sample.item);
  return { state: result.state, shownFeedback: feedbackIdentifiers(parse(result.template)) };
};

describe('samples', () => {
  it('have unique ids', () => {
    const ids = samples.map(sample => sample.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe.each(samples)('$id sample', (sample) => {
  const doc = parse(sample.item);
  const body = doc.querySelector('qti-item-body')!;

  it('is well-formed XML', () => {
    expect(doc.querySelector('parsererror')).toBeNull();
  });

  it('has a description', () => {
    expect(sample.description.trim()).not.toBe('');
  });

  it('has a one-line summary', () => {
    expect(sample.summary.trim()).not.toBe('');
    expect(sample.summary).not.toContain('\n');
  });

  it('lists the interaction types it uses', () => {
    const used = new Set(Array.from(body.querySelectorAll('*'))
      .map(element => element.tagName.match(/^qti-(.+)-interaction$/)?.[1])
      .filter((type): type is string => type !== undefined));
    expect(new Set(sample.interactionTypes)).toEqual(used);
  });

  it('uses response processing the editor can manage', () => {
    const [metadata] = parseXmlToSlate(sample.item);
    expect((metadata as DocumentMetadata).responseProcessing.mode).not.toBe('custom');
  });

  it('round-trips through the editor unchanged', () => {
    const roundTripped = parse(roundTripThroughEditor(sample.item));
    expect(canonicalize(roundTripped.documentElement).join('\n'))
      .toBe(canonicalize(doc.documentElement).join('\n'));
  });

  it('declares a correct response for every response', () => {
    if (isExternallyScored(doc)) return;
    for (const decl of responseDeclarations(doc)) {
      expect(decl.querySelectorAll('qti-correct-response > qti-value').length,
        decl.getAttribute('identifier') ?? '').toBeGreaterThan(0);
    }
  });

  it('sets every feedback identifier it shows', () => {
    const setIdentifiers = new Set(
      Array.from(doc.querySelectorAll('qti-response-processing qti-base-value[base-type="identifier"]'))
        .map(value => value.textContent?.trim())
    );
    for (const identifier of feedbackIdentifiers(body)) {
      expect(setIdentifiers).toContain(identifier);
    }
  });

  it('has a worked solution unless human scored', () => {
    if (isExternallyScored(doc)) return;
    expect(feedbackIdentifiers(body)).toContain('ITEM_completed');
  });

  it('leaves verdict styling to the delivery system', () => {
    expect(body.querySelectorAll('[data-feedback-type]')).toHaveLength(0);
  });

  it('shuffles selectable options', () => {
    for (const interaction of body.querySelectorAll(SHUFFLED_INTERACTIONS.join(', '))) {
      expect(interaction.getAttribute('shuffle'), interaction.tagName).toBe('true');
    }
  });

  it('requires a selection in choice interactions', () => {
    for (const interaction of body.querySelectorAll('qti-choice-interaction')) {
      expect(Number(interaction.getAttribute('min-choices')), interaction.outerHTML).toBeGreaterThanOrEqual(1);
    }
  });

  it('requires a response in text entries', () => {
    for (const interaction of body.querySelectorAll('qti-text-entry-interaction')) {
      expect(interaction.getAttribute('pattern-mask')).toBe('.+');
      expect(interaction.getAttribute('data-patternmask-message')).toBe('Response required');
    }
  });

  it('requires a selection in drop-downs', () => {
    for (const interaction of body.querySelectorAll('qti-inline-choice-interaction')) {
      expect(interaction.getAttribute('required')).toBe('true');
    }
  });

  it('requires every gap to be filled', () => {
    for (const interaction of body.querySelectorAll('qti-gap-match-interaction')) {
      expect(interaction.getAttribute('min-associations'))
        .toBe(String(interaction.querySelectorAll('qti-gap').length));
    }
  });

  // max-associations defaults to 1 (QTI 3 GapMatchInteraction); 0 lets every gap be filled
  it('lets every gap be filled', () => {
    for (const interaction of body.querySelectorAll('qti-gap-match-interaction')) {
      expect(interaction.getAttribute('max-associations')).toBe('0');
    }
  });

  it('requires a response in extended text', () => {
    for (const interaction of body.querySelectorAll('qti-extended-text-interaction')) {
      expect(interaction.getAttribute('min-strings')).toBe('1');
    }
  });

  it('shows a character counter on free-text extended text', () => {
    for (const interaction of body.querySelectorAll('qti-extended-text-interaction')) {
      const responseIdentifier = interaction.getAttribute('response-identifier');
      const decl = doc.querySelector(`qti-response-declaration[identifier="${responseIdentifier}"]`);
      if (decl?.getAttribute('data-response-type') === 'formula') continue;
      expect(interaction.hasAttribute('expected-length')).toBe(true);
      expect(interaction.classList.contains('qti-counter-up')).toBe(true);
    }
  });

  if (isExternallyScored(doc)) {
    it('awaits manual scoring after submission', async () => {
      const { state } = await submitAndListFeedback(sample, { RESPONSE: 'A learner response.' });
      expect(state.pendingManualScoring).toBeTruthy();
    });
    return;
  }

  it('scores the correct response as fully correct', async () => {
    const { state, shownFeedback } = await submitAndListFeedback(sample, correctSubmission(doc));
    expect(state.score?.max).toBeGreaterThan(0);
    expect(state.score?.raw).toBe(state.score?.max);
    expect(shownFeedback).toContain('ITEM_completed');
  });

  it.each(acceptedVariants[sample.id] ?? [])('scores the accepted variant %j as correct', async (submission) => {
    const { state } = await submitAndListFeedback(sample, submission);
    expect(state.score?.raw).toBe(state.score?.max);
  });

  it.each(rejectedVariants[sample.id] ?? [])('scores the rejected variant %j as incorrect', async (submission) => {
    const { state } = await submitAndListFeedback(sample, submission);
    expect(state.score?.raw).toBe(0);
  });

  it.each(partialCredit[sample.id] ?? [])('scores the partly correct response $submission as $raw', async ({ submission, raw }) => {
    const { state } = await submitAndListFeedback(sample, submission);
    expect(state.score?.raw).toBe(raw);
  });

  it('scores an incorrect response as incorrect', async () => {
    const submission = incorrectSubmissions[sample.id];
    expect(submission, 'add an incorrect submission for this sample').toBeDefined();
    const { state, shownFeedback } = await submitAndListFeedback(sample, submission);
    expect(state.score?.raw).toBe(0);
    expect(shownFeedback).toContain('ITEM_completed');
  });
});

/* tries under maxTries: 'smart', for samples whose match-group decides which
 * pairings a learner can guess between */
const smartTries: Record<string, number> = {
  /* 3 cause options for one gap, 3 effect options for the other: 6 pairings */
  'nclex-drag-and-drop-rationale': 3,
  /* 3 cause options for one gap, 5 effect options for each of two: 13 pairings */
  'nclex-drag-and-drop-rationale-triad': 4,
  /* 14 options, each for one column */
  'nclex-bowtie': 4,
};

describe.each(Object.entries(smartTries))('%s sample', (id, tries) => {
  it(`gets ${tries} smart tries`, async () => {
    const sample = samples.find(candidate => candidate.id === id);
    expect(sample, 'no sample has this id').toBeDefined();
    const { state } = await beginAttempt(sample!.item, undefined, { maxTries: 'smart' });
    expect(state.triesAllowed).toBe(tries);
  });
});
