import { createEditor, type Descendant } from 'slate';
import { describe, expect, it } from 'vitest';
import { withQtiInteractions } from '../../plugins/withQtiInteractions.js';
import type { CustomEditor, QtiGapMatchInteraction } from '../../types.js';
import {
  findGapMatchInteraction,
  getChoiceIdentifiers,
  getGapIdentifiers,
  removeMatchGroupReferences,
  renameMatchGroupReferences,
} from './matchGroups.js';

function createInteraction(): QtiGapMatchInteraction {
  return {
    type: 'qti-gap-match-interaction',
    attributes: { 'response-identifier': 'RESPONSE' },
    responseDeclaration: { tagName: 'qti-response-declaration', attributes: {}, children: [] },
    children: [
      {
        type: 'gap-match-choices',
        children: [
          { type: 'qti-gap-text', attributes: { identifier: 'C', 'match-group': 'G1' }, children: [{ text: 'bleeding' }] },
          { type: 'qti-gap-text', attributes: { identifier: 'E', 'match-group': 'G1 G2' }, children: [{ text: 'platelets' }] },
        ],
      },
      {
        type: 'gap-match-content',
        children: [
          {
            type: 'paragraph',
            attributes: {},
            children: [
              { text: 'At risk for ' },
              { type: 'qti-gap', attributes: { identifier: 'G1', 'match-group': 'C' }, children: [{ text: '' }] },
              { text: ', evidenced by ' },
              { type: 'qti-gap', attributes: { identifier: 'G2' }, children: [{ text: '' }] },
              { text: '' },
            ],
          },
        ],
      },
    ],
  } as QtiGapMatchInteraction;
}

function createTestEditor(): CustomEditor {
  const editor = withQtiInteractions(createEditor() as CustomEditor);
  editor.children = [createInteraction() as unknown as Descendant];
  return editor;
}

function matchGroups(editor: CustomEditor): Record<string, string | undefined> {
  const [choices, content] = (editor.children[0] as QtiGapMatchInteraction).children as any[];
  const gaps = content.children[0].children.filter((node: any) => node.type === 'qti-gap');
  return Object.fromEntries(
    [...choices.children, ...gaps].map((node: any) => [node.attributes.identifier, node.attributes['match-group']])
  );
}

describe('matchGroups', () => {
  it('lists the choice and gap identifiers', () => {
    expect(getChoiceIdentifiers(createInteraction())).toEqual(['C', 'E']);
    expect(getGapIdentifiers(createInteraction())).toEqual(['G1', 'G2']);
  });

  it('finds the interaction above a gap', () => {
    const editor = createTestEditor();
    expect(findGapMatchInteraction(editor, [0, 1, 0, 1])?.interactionPath).toEqual([0]);
  });

  it('renames a gap in the choices that name it, not in the gaps', () => {
    const editor = createTestEditor();
    renameMatchGroupReferences(editor, [0], 'gap', 'G1', 'RISK');
    expect(matchGroups(editor)).toEqual({ C: 'RISK', E: 'RISK G2', G1: 'C', G2: undefined });
  });

  it('renames a choice in the gaps that name it', () => {
    const editor = createTestEditor();
    renameMatchGroupReferences(editor, [0], 'choice', 'C', 'bleeding');
    expect(matchGroups(editor)).toEqual({ C: 'G1', E: 'G1 G2', G1: 'bleeding', G2: undefined });
  });

  it('leaves the match-groups alone while an identifier is empty', () => {
    const editor = createTestEditor();
    renameMatchGroupReferences(editor, [0], 'gap', 'G1', '');
    expect(matchGroups(editor).C).toBe('G1');
  });

  it('drops a deleted gap from the choices, removing a match-group left empty', () => {
    const editor = createTestEditor();
    removeMatchGroupReferences(editor, [0], 'gap', 'G1');
    expect(matchGroups(editor)).toEqual({ C: undefined, E: 'G2', G1: 'C', G2: undefined });
  });

  it('drops a deleted choice from the gaps', () => {
    const editor = createTestEditor();
    removeMatchGroupReferences(editor, [0], 'choice', 'C');
    expect(matchGroups(editor).G1).toBeUndefined();
  });
});
