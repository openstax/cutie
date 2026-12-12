import { createEditor, type Descendant, Editor, Element } from 'slate';
import { describe, expect, it } from 'vitest';
import { withQtiInteractions } from '../plugins/withQtiInteractions.js';
import type { CustomEditor } from '../types.js';
import { insertChoiceInteraction } from './choice/insertion.js';
import { insertGapMatchInteraction } from './gapMatch/insertion.js';
import { insertInlineChoiceInteraction } from './inlineChoice/insertion.js';
import { insertMatchInteraction } from './match/insertion.js';

function createTestEditor(): CustomEditor {
  const editor = withQtiInteractions(createEditor() as CustomEditor);
  editor.children = [
    { type: 'paragraph', children: [{ text: '' }], attributes: {} },
  ] as Descendant[];
  editor.selection = { anchor: { path: [0, 0], offset: 0 }, focus: { path: [0, 0], offset: 0 } };
  return editor;
}

function findInteraction(editor: CustomEditor, type: string): Element {
  const [entry] = Editor.nodes(editor, {
    at: [],
    match: n => Element.isElement(n) && 'type' in n && n.type === type,
  });
  expect(entry).toBeDefined();
  return entry[0] as Element;
}

describe('interaction insertion', () => {
  it.each([
    ['qti-choice-interaction', insertChoiceInteraction],
    ['qti-inline-choice-interaction', insertInlineChoiceInteraction],
    ['qti-match-interaction', insertMatchInteraction],
    ['qti-gap-match-interaction', insertGapMatchInteraction],
  ] as const)('inserts %s with no shuffle attribute', (type, insert) => {
    const editor = createTestEditor();
    insert(editor);
    const interaction = findInteraction(editor, type) as Element & { attributes: Record<string, unknown> };
    expect('shuffle' in interaction.attributes).toBe(false);
  });

  // QTI 3 defaults max-associations to 1, so a new item states it has no limit
  it.each([
    ['qti-match-interaction', insertMatchInteraction],
    ['qti-gap-match-interaction', insertGapMatchInteraction],
  ] as const)('inserts %s with max-associations="0"', (type, insert) => {
    const editor = createTestEditor();
    insert(editor);
    const interaction = findInteraction(editor, type) as Element & { attributes: Record<string, unknown> };
    expect(interaction.attributes['max-associations']).toBe('0');
  });

  it('does not reuse the response identifier of an interaction it passes through', () => {
    const editor = createTestEditor();
    editor.children = [
      {
        type: 'qti-unknown',
        originalTagName: 'qti-associate-interaction',
        attributes: { 'response-identifier': 'RESPONSE' },
        children: [{ text: '' }],
        isVoid: true,
        responseDeclarations: {
          RESPONSE: { tagName: 'qti-response-declaration', attributes: { identifier: 'RESPONSE' }, children: [] },
        },
      },
      { type: 'paragraph', children: [{ text: '' }], attributes: {} },
    ] as Descendant[];
    editor.selection = { anchor: { path: [1, 0], offset: 0 }, focus: { path: [1, 0], offset: 0 } };

    insertChoiceInteraction(editor);

    const choice = findInteraction(editor, 'qti-choice-interaction') as Element & { attributes: Record<string, string> };
    expect(choice.attributes['response-identifier']).not.toBe('RESPONSE');
  });
});
