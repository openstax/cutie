import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { act, startTransition, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createEditor, Node, Transforms, type Descendant, type Element, type Path } from 'slate';
import { Slate, withReact } from 'slate-react';
import { MatchPropertiesPanel, SimpleAssociableChoicePropertiesPanel } from './PropertiesPanel.js';
import type { ElementAttributes, QtiMatchInteraction, QtiSimpleAssociableChoice, XmlNode } from '../../types.js';

// Tell React this environment supports act()
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const choice = (attributes: QtiSimpleAssociableChoice['attributes']): QtiSimpleAssociableChoice => ({
  type: 'qti-simple-associable-choice',
  attributes,
  children: [{ text: attributes.identifier }],
});

describe('SimpleAssociableChoicePropertiesPanel', () => {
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

  /** Render the panel for one source choice, in an editor holding all the given sources */
  const renderPanel = (sources: QtiSimpleAssociableChoice[]) => {
    const value = [{
      type: 'qti-match-interaction',
      attributes: { 'response-identifier': 'RESPONSE' },
      children: [
        { type: 'match-source-set', children: sources },
        { type: 'match-target-set', children: [choice({ identifier: 'T1', 'match-max': '1' })] },
      ],
    }] as unknown as Descendant[];
    const editor = withReact(createEditor());
    const onUpdate = vi.fn<(path: Path, attributes: ElementAttributes) => void>();
    // Selection and saved attributes live in state, as in SlateEditor, so a
    // switch keeps the same panel instance and saves reach the panel
    let setSelected!: (index: number) => void;
    function Host() {
      const [index, setIndex] = useState(0);
      const [saved, setSaved] = useState(sources);
      setSelected = setIndex;
      const update = (path: Path, attributes: ElementAttributes) => {
        onUpdate(path, attributes);
        setSaved(current => current.map((c, i) => (
          i === path[2] ? { ...c, attributes: attributes as QtiSimpleAssociableChoice['attributes'] } : c
        )));
      };
      return (
        <Slate editor={editor} initialValue={value}>
          <SimpleAssociableChoicePropertiesPanel element={saved[index]} path={[0, 0, index]} onUpdate={update} />
        </Slate>
      );
    }
    act(() => root.render(<Host />));
    const select = (index: number) => {
      act(() => setSelected(index));
    };
    /**
     * Select another choice at a lower priority, and blur the field while that
     * render is pending: the order Slate's selection change and the blur can
     * land in, in Chrome
     */
    const selectWhileBlurring = async (index: number, input: HTMLInputElement) => {
      await act(async () => {
        startTransition(() => setSelected(index));
        input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      });
    };
    return { editor, onUpdate, select, selectWhileBlurring };
  };
  const render = (source: QtiSimpleAssociableChoice) => renderPanel([source]).onUpdate;

  const matchMax = () => container.querySelector<HTMLInputElement>('input[type="number"]')!;

  it('shows a missing match-max as an empty required count, not a default', () => {
    render(choice({ identifier: 'S1' }));
    expect(matchMax().value).toBe('');
    expect(matchMax().getAttribute('aria-required')).toBe('true');
    expect(container.querySelector('.property-error')?.textContent)
      .toBe('Required. Enter a whole number, 0 or more.');
  });

  it('shows a saved match-max', () => {
    render(choice({ identifier: 'S1', 'match-max': '3' }));
    expect(matchMax().value).toBe('3');
    expect(container.querySelector('.property-error')?.textContent).toBe('');
  });

  describe('switching to another choice mid-edit', () => {
    const setValue = (element: HTMLInputElement, text: string) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      act(() => {
        setter.call(element, text);
        element.dispatchEvent(new Event('input', { bubbles: true }));
      });
    };
    const blur = (element: HTMLInputElement) => {
      act(() => {
        element.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      });
    };
    const errorText = () => container.querySelector('.property-error')?.textContent;
    const sources = () => [
      choice({ identifier: 'S1', 'match-max': '2' }),
      choice({ identifier: 'S2', 'match-max': '1' }),
    ];

    it('shows the new choice\'s value when the blur lands during the switch', async () => {
      const { onUpdate, selectWhileBlurring } = renderPanel(sources());
      setValue(matchMax(), '4');
      expect(onUpdate).toHaveBeenCalledTimes(1);

      await selectWhileBlurring(1, matchMax());
      expect(matchMax().value).toBe('1');
      expect(errorText()).toBe('');
      expect(onUpdate).toHaveBeenCalledTimes(1);
      expect(onUpdate.mock.calls[0][0]).toEqual([0, 0, 0]);
    });

    it('shows the new choice\'s value after an edit and blur', () => {
      const { onUpdate, select } = renderPanel(sources());
      setValue(matchMax(), '4');
      expect(onUpdate).toHaveBeenCalledTimes(1);
      expect(onUpdate.mock.calls[0][0]).toEqual([0, 0, 0]);

      blur(matchMax());
      select(1);
      expect(matchMax().value).toBe('1');
      expect(errorText()).toBe('');
      expect(onUpdate).toHaveBeenCalledTimes(1);
    });

    it('drops an invalid draft and its error, whether blur comes before or after', () => {
      const { onUpdate, select } = renderPanel(sources());
      setValue(matchMax(), '-1');
      expect(errorText()).not.toBe('');

      select(1);
      expect(matchMax().value).toBe('1');
      expect(errorText()).toBe('');

      blur(matchMax());
      expect(matchMax().value).toBe('1');
      expect(errorText()).toBe('');
      expect(onUpdate).not.toHaveBeenCalled();
    });
  });

  describe('moving a choice', () => {
    const sources = () => [
      choice({ identifier: 'S1', 'match-max': '1' }),
      choice({ identifier: 'S2', 'match-max': '1' }),
      choice({ identifier: 'S3', 'match-max': '1' }),
    ];
    const moveDown = () => container.querySelector<HTMLButtonElement>('button[title="Move down"]')!;
    const click = (button: HTMLButtonElement) => {
      act(() => button.click());
    };
    const sourceOrder = (editor: ReturnType<typeof renderPanel>['editor']) =>
      (Node.get(editor, [0, 0]) as Element).children.map((c) => Node.string(c));

    it('moves the first choice down one place', () => {
      const { editor } = renderPanel(sources());
      click(moveDown());
      expect(sourceOrder(editor)).toEqual(['S2', 'S1', 'S3']);
    });

    it('moves the second-to-last choice to the end, keeping the selection in it', () => {
      const { editor, select } = renderPanel(sources());
      select(1);
      act(() => Transforms.select(editor, [0, 0, 1, 0]));
      click(moveDown());
      expect(sourceOrder(editor)).toEqual(['S1', 'S3', 'S2']);
      expect(Node.has(editor, editor.selection!.anchor.path)).toBe(true);
      expect(Node.string(Node.parent(editor, editor.selection!.anchor.path))).toBe('S2');
    });

    it('marks move down unavailable on the last choice, and does nothing', () => {
      const { editor, select } = renderPanel(sources());
      select(2);
      expect(moveDown().getAttribute('aria-disabled')).toBe('true');
      expect(moveDown().hasAttribute('disabled')).toBe(false);
      click(moveDown());
      expect(sourceOrder(editor)).toEqual(['S1', 'S2', 'S3']);
    });
  });
});

describe('MatchPropertiesPanel', () => {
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

  /** Render the panel for an interaction with source S1 and target T1 */
  const render = (declarationChild: XmlNode) => {
    const interaction = {
      type: 'qti-match-interaction',
      attributes: { 'response-identifier': 'RESPONSE' },
      children: [
        { type: 'match-source-set', children: [choice({ identifier: 'S1', 'match-max': '1' })] },
        { type: 'match-target-set', children: [choice({ identifier: 'T1', 'match-max': '1' })] },
      ],
      responseDeclaration: {
        tagName: 'qti-response-declaration',
        attributes: { identifier: 'RESPONSE', cardinality: 'multiple', 'base-type': 'directedPair' },
        children: [declarationChild],
      },
    } as unknown as QtiMatchInteraction;
    const editor = withReact(createEditor());
    act(() => root.render(
      <Slate editor={editor} initialValue={[interaction] as unknown as Descendant[]}>
        <MatchPropertiesPanel element={interaction} path={[0]} onUpdate={vi.fn()} />
      </Slate>
    ));
  };
  const labelled = (label: string) =>
    container.querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`)!;

  it('reads a correct pair separated by more than one space', () => {
    render({
      tagName: 'qti-correct-response',
      attributes: {},
      children: [{ tagName: 'qti-value', attributes: {}, children: ['S1  T1'] }],
    });
    expect(labelled('Pairing 1 source').value).toBe('S1');
    expect(labelled('Pairing 1 target').value).toBe('T1');
  });

  it('reads a mapping key separated by more than one space', () => {
    render({
      tagName: 'qti-mapping',
      attributes: { 'default-value': '0' },
      children: [{ tagName: 'qti-map-entry', attributes: { 'map-key': 'S1  T1', 'mapped-value': '1' }, children: [] }],
    });
    expect(labelled('Mapping 1 source').value).toBe('S1');
    expect(labelled('Mapping 1 target').value).toBe('T1');
  });
});
