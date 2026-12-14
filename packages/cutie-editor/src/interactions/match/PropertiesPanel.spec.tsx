import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createEditor, type Descendant } from 'slate';
import { Slate, withReact } from 'slate-react';
import { SimpleAssociableChoicePropertiesPanel } from './PropertiesPanel.js';
import type { QtiSimpleAssociableChoice } from '../../types.js';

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

  const render = (source: QtiSimpleAssociableChoice) => {
    const value = [{
      type: 'qti-match-interaction',
      attributes: { 'response-identifier': 'RESPONSE' },
      children: [
        { type: 'match-source-set', children: [source] },
        { type: 'match-target-set', children: [choice({ identifier: 'T1', 'match-max': '1' })] },
      ],
    }] as unknown as Descendant[];
    const editor = withReact(createEditor());
    const onUpdate = vi.fn();
    act(() => {
      root.render(
        <Slate editor={editor} initialValue={value}>
          <SimpleAssociableChoicePropertiesPanel element={source} path={[0, 0, 0]} onUpdate={onUpdate} />
        </Slate>,
      );
    });
    return onUpdate;
  };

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
});
