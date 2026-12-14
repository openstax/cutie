import type { Element } from 'slate';
import { describe, expect, it } from 'vitest';
import { choiceInteractionConfig } from '../interactions/choice/config.js';
import { extendedTextInteractionConfig } from '../interactions/extendedText/config.js';
import { gapMatchInteractionConfig } from '../interactions/gapMatch/config.js';
import { inlineChoiceInteractionConfig } from '../interactions/inlineChoice/config.js';
import { matchInteractionConfig } from '../interactions/match/config.js';
import { textEntryInteractionConfig } from '../interactions/textEntry/config.js';
import type { ElementConfig, XmlNode } from '../types.js';
import { responseOutcomeFeedbackIdentifiers } from './feedbackIdentifiers.js';

const correctResponse: XmlNode = {
  tagName: 'qti-correct-response',
  attributes: {},
  children: [{ tagName: 'qti-value', attributes: {}, children: ['A'] }],
};
const mapping: XmlNode = {
  tagName: 'qti-mapping',
  attributes: { 'default-value': '0' },
  children: [{ tagName: 'qti-map-entry', attributes: { 'map-key': 'A', 'mapped-value': '1' }, children: [] }],
};
const declaration = (...children: XmlNode[]): XmlNode => ({
  tagName: 'qti-response-declaration',
  attributes: { identifier: 'R', cardinality: 'single', 'base-type': 'identifier' },
  children,
});
const wording = { correct: 'right', incorrect: 'wrong' };

describe('responseOutcomeFeedbackIdentifiers', () => {
  it('should offer nothing without a correct response', () => {
    expect(responseOutcomeFeedbackIdentifiers('R', undefined, wording)).toEqual([]);
    expect(responseOutcomeFeedbackIdentifiers('R', declaration(mapping), wording)).toEqual([]);
  });

  it('should offer correct and incorrect, with the caller\'s wording', () => {
    expect(responseOutcomeFeedbackIdentifiers('R', declaration(correctResponse), wording)).toEqual([
      { id: 'R_correct', label: 'R is correct', description: 'right' },
      { id: 'R_incorrect', label: 'R is incorrect', description: 'wrong' },
    ]);
  });

  it('should offer partial too for a mapped response', () => {
    const ids = responseOutcomeFeedbackIdentifiers('R', declaration(correctResponse, mapping), wording).map((each) => each.id);
    expect(ids).toEqual(['R_correct', 'R_incorrect', 'R_partial']);
  });

  it.each([
    ['choice', choiceInteractionConfig],
    ['text entry', textEntryInteractionConfig],
    ['gap match', gapMatchInteractionConfig],
    ['match', matchInteractionConfig],
    ['inline choice', inlineChoiceInteractionConfig],
    ['extended text', extendedTextInteractionConfig],
  ] as Array<[string, ElementConfig]>)('should be what the %s interaction offers', (_name, config) => {
    const element = (responseDeclaration: XmlNode) => ({
      attributes: { 'response-identifier': 'R' },
      responseDeclaration,
      children: [],
      choices: [],
    }) as unknown as Element;
    const outcomeIds = (responseDeclaration: XmlNode) => config.getFeedbackIdentifiers!(element(responseDeclaration))!
      .identifiers.map((each) => each.id)
      .filter((id) => /_(correct|incorrect|partial)$/.test(id));

    expect(outcomeIds(declaration(correctResponse, mapping))).toEqual(['R_correct', 'R_incorrect', 'R_partial']);
    expect(outcomeIds(declaration(correctResponse))).toEqual(['R_correct', 'R_incorrect']);
  });
});
