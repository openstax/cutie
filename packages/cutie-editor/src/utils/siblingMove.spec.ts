import { createEditor, Node, Transforms } from 'slate';
import type { Descendant, Editor, Element } from 'slate';
import { describe, expect, it } from 'vitest';
import { canMovePastPeer, moveNodePastPeer } from './siblingMove.js';

const isChoice = (el: Element) => 'type' in el && el.type === 'qti-simple-choice';

const choice = (name: string) => ({ type: 'qti-simple-choice', children: [{ text: name }] });
const other = (name: string) => ({ type: 'paragraph', children: [{ text: name }] });

/** An editor with one container holding the given children */
const editorWith = (children: unknown[]): Editor => {
  const editor = createEditor();
  editor.children = [{ type: 'qti-choice-interaction', children }] as unknown as Descendant[];
  return editor;
};

/** Text of each child of the container, in order */
const order = (editor: Editor) =>
  (editor.children[0] as Element).children.map((c) => Node.string(c));

const container = (editor: Editor) => editor.children[0] as Element;

describe('moveNodePastPeer', () => {
  const three = () => editorWith([choice('S1'), choice('S2'), choice('S3')]);

  it('moves the first choice down one place', () => {
    const editor = three();
    moveNodePastPeer(editor, [0, 0], 'next', isChoice);
    expect(order(editor)).toEqual(['S2', 'S1', 'S3']);
  });

  it('moves the second-to-last choice down to the end', () => {
    const editor = three();
    moveNodePastPeer(editor, [0, 1], 'next', isChoice);
    expect(order(editor)).toEqual(['S1', 'S3', 'S2']);
  });

  it('keeps the selection on the moved choice', () => {
    const editor = three();
    Transforms.select(editor, { path: [0, 1, 0], offset: 1 });
    moveNodePastPeer(editor, [0, 1], 'next', isChoice);
    expect(order(editor)).toEqual(['S1', 'S3', 'S2']);
    const anchor = editor.selection!.anchor.path;
    expect(Node.has(editor, anchor)).toBe(true);
    expect(Node.string(Node.get(editor, anchor))).toBe('S2');
  });

  it('does nothing past either end', () => {
    const editor = three();
    moveNodePastPeer(editor, [0, 2], 'next', isChoice);
    expect(order(editor)).toEqual(['S1', 'S2', 'S3']);
    moveNodePastPeer(editor, [0, 0], 'previous', isChoice);
    expect(order(editor)).toEqual(['S1', 'S2', 'S3']);
  });

  it('moves the last choice up one place', () => {
    const editor = three();
    moveNodePastPeer(editor, [0, 2], 'previous', isChoice);
    expect(order(editor)).toEqual(['S1', 'S3', 'S2']);
  });

  describe('with siblings that are not peers', () => {
    const mixed = () => editorWith([other('P'), choice('C1'), other('X'), choice('C2')]);

    it('does not move the first choice up past a non-peer', () => {
      const editor = mixed();
      moveNodePastPeer(editor, [0, 1], 'previous', isChoice);
      expect(order(editor)).toEqual(['P', 'C1', 'X', 'C2']);
    });

    it('moves down past the next peer, leaving the non-peer before it', () => {
      const editor = mixed();
      moveNodePastPeer(editor, [0, 1], 'next', isChoice);
      expect(order(editor)).toEqual(['P', 'X', 'C2', 'C1']);
    });

    it('moves up past the previous peer, leaving the non-peer after it', () => {
      const editor = mixed();
      moveNodePastPeer(editor, [0, 3], 'previous', isChoice);
      expect(order(editor)).toEqual(['P', 'C2', 'C1', 'X']);
    });

  });
});

describe('canMovePastPeer', () => {
  it('is false at both ends', () => {
    const editor = editorWith([choice('S1'), choice('S2')]);
    expect(canMovePastPeer(container(editor), 0, 'previous', isChoice)).toBe(false);
    expect(canMovePastPeer(container(editor), 0, 'next', isChoice)).toBe(true);
    expect(canMovePastPeer(container(editor), 1, 'previous', isChoice)).toBe(true);
    expect(canMovePastPeer(container(editor), 1, 'next', isChoice)).toBe(false);
  });

  it('skips non-peer elements and text nodes', () => {
    const editor = editorWith([choice('C1'), { text: '' }, other('X'), choice('C2')]);
    expect(canMovePastPeer(container(editor), 0, 'next', isChoice)).toBe(true);
    expect(canMovePastPeer(container(editor), 3, 'previous', isChoice)).toBe(true);
  });

  it('is false when only non-peers lie beyond', () => {
    const editor = editorWith([other('P'), choice('C1'), { text: '' }, other('X')]);
    expect(canMovePastPeer(container(editor), 1, 'previous', isChoice)).toBe(false);
    expect(canMovePastPeer(container(editor), 1, 'next', isChoice)).toBe(false);
  });
});
