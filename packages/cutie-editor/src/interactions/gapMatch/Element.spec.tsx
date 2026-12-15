import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createEditor, type Descendant } from 'slate';
import { Slate, withReact, type RenderElementProps } from 'slate-react';
import { GapElement, GapMatchInteractionElement } from './Element.js';
import type { QtiGap, QtiGapMatchInteraction } from '../../types.js';

// Tell React this environment supports act()
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('GapMatchInteractionElement', () => {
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

  const attributes = { 'data-slate-node': 'element', ref: null } as unknown as RenderElementProps['attributes'];

  it('shows the correct choice for a gap whose pair is separated by more than one space', () => {
    const gap: QtiGap = { type: 'qti-gap', attributes: { identifier: 'G1' }, children: [{ text: '' }] };
    const interaction = {
      type: 'qti-gap-match-interaction',
      attributes: { 'response-identifier': 'RESPONSE' },
      children: [],
      responseDeclaration: {
        tagName: 'qti-response-declaration',
        attributes: { identifier: 'RESPONSE', cardinality: 'multiple', 'base-type': 'directedPair' },
        children: [{
          tagName: 'qti-correct-response',
          attributes: {},
          children: [{ tagName: 'qti-value', attributes: {}, children: ['A  G1'] }],
        }],
      },
    } as QtiGapMatchInteraction;
    const editor = withReact(createEditor());
    act(() => root.render(
      <Slate editor={editor} initialValue={[interaction] as unknown as Descendant[]}>
        <GapMatchInteractionElement attributes={attributes} element={interaction}>
          <GapElement attributes={attributes} element={gap}>{null}</GapElement>
        </GapMatchInteractionElement>
      </Slate>
    ));
    expect(container.textContent).toContain('Gap G1: A');
  });
});
