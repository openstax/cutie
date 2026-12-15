import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createEditor, Editor, Element, Node, Transforms, type Descendant, type Path } from 'slate';
import { Slate, withReact } from 'slate-react';
import { SimpleChoicePropertiesPanel } from './PropertiesPanel.js';
import { simpleChoiceConfig } from './config.js';
import type { ElementAttributes, QtiSimpleChoice } from '../../types.js';

// Tell React this environment supports act()
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const choice = (identifier: string): QtiSimpleChoice => ({
  type: 'qti-simple-choice',
  attributes: { identifier },
  children: [
    { type: 'choice-id-label', children: [{ text: '' }], attributes: { identifier } },
    {
      type: 'choice-content',
      children: [{ type: 'paragraph', children: [{ text: identifier }], attributes: {} }],
      attributes: {},
    },
  ],
} as unknown as QtiSimpleChoice);

describe('SimpleChoicePropertiesPanel', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  /**
   * Render the panel for the choice at `index` of an interaction holding a
   * prompt then choices A, B and C
   */
  const renderPanel = (index: number) => {
    const choices = [choice('A'), choice('B'), choice('C')];
    const value = [{
      type: 'qti-choice-interaction',
      attributes: { 'response-identifier': 'RESPONSE', 'max-choices': '1' },
      children: [
        { type: 'qti-prompt', children: [{ text: 'Pick one' }] },
        ...choices,
      ],
    }] as unknown as Descendant[];
    const editor = withReact(createEditor());
    const onUpdate = vi.fn<(path: Path, attributes: ElementAttributes) => void>();
    act(() => root.render(
      <Slate editor={editor} initialValue={value}>
        <SimpleChoicePropertiesPanel element={choices[index]} path={[0, index + 1]} onUpdate={onUpdate} />
      </Slate>
    ));
    return editor;
  };

  const button = (title: string) => container.querySelector<HTMLButtonElement>(`button[title="${title}"]`)!;
  const click = (title: string) => {
    act(() => button(title).click());
  };
  /** The prompt's text then each choice's identifier, in order */
  const order = (editor: Editor) =>
    (Node.get(editor, [0]) as Element).children.map((c) =>
      Element.isElement(c) && simpleChoiceConfig.matches(c)
        ? (c as QtiSimpleChoice).attributes.identifier
        : Node.string(c));

  it('moves the first choice down one place, past the next choice', () => {
    const editor = renderPanel(0);
    click('Move down');
    expect(order(editor)).toEqual(['Pick one', 'B', 'A', 'C']);
  });

  it('moves the second-to-last choice to the end, keeping the selection in it', () => {
    const editor = renderPanel(1);
    act(() => Transforms.select(editor, { path: [0, 2, 1, 0, 0], offset: 0 }));
    click('Move down');
    expect(order(editor)).toEqual(['Pick one', 'A', 'C', 'B']);
    expect(Node.has(editor, editor.selection!.anchor.path)).toBe(true);
    const above = Editor.above(editor, {
      at: editor.selection!,
      match: (n) => Element.isElement(n) && simpleChoiceConfig.matches(n),
    });
    expect((above?.[0] as QtiSimpleChoice | undefined)?.attributes.identifier).toBe('B');
  });

  it('marks move up unavailable on the first choice, after the prompt', () => {
    const editor = renderPanel(0);
    expect(button('Move up').getAttribute('aria-disabled')).toBe('true');
    expect(button('Move up').hasAttribute('disabled')).toBe(false);
    click('Move up');
    expect(order(editor)).toEqual(['Pick one', 'A', 'B', 'C']);
  });
});
