import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createEditor, type Descendant, type Path } from 'slate';
import { Slate, withReact } from 'slate-react';
import { GapMatchPropertiesPanel } from './PropertiesPanel.js';
import type { ElementAttributes, QtiGapMatchInteraction, XmlNode } from '../../types.js';
import { getCorrectValues } from '../../utils/responseDeclaration.js';

// Tell React this environment supports act()
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('GapMatchPropertiesPanel', () => {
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

  const gapText = (identifier: string) => ({
    type: 'qti-gap-text',
    attributes: { identifier, 'match-max': '1' },
    children: [{ text: identifier }],
  });
  const gap = (identifier: string) => ({
    type: 'qti-gap',
    attributes: { identifier },
    children: [{ text: '' }],
  });

  /** Render the panel for an interaction with choices A, B and gaps G1, G2 */
  const render = (declarationChildren: XmlNode[]) => {
    const interaction = {
      type: 'qti-gap-match-interaction',
      attributes: { 'response-identifier': 'RESPONSE' },
      children: [
        { type: 'gap-match-choices', children: [gapText('A'), gapText('B')] },
        {
          type: 'gap-match-content',
          children: [{ type: 'paragraph', children: [{ text: '' }, gap('G1'), { text: '' }, gap('G2'), { text: '' }] }],
        },
      ],
      responseDeclaration: {
        tagName: 'qti-response-declaration',
        attributes: { identifier: 'RESPONSE', cardinality: 'multiple', 'base-type': 'directedPair' },
        children: declarationChildren,
      },
    } as unknown as QtiGapMatchInteraction;
    const editor = withReact(createEditor());
    const onUpdate = vi.fn<(path: Path, attributes: ElementAttributes, responseDeclaration?: XmlNode) => void>();
    act(() => root.render(
      <Slate editor={editor} initialValue={[interaction] as unknown as Descendant[]}>
        <GapMatchPropertiesPanel element={interaction} path={[0]} onUpdate={onUpdate} />
      </Slate>
    ));
    return onUpdate;
  };

  const correctResponse = (...values: string[]): XmlNode => ({
    tagName: 'qti-correct-response',
    attributes: {},
    children: values.map((value) => ({ tagName: 'qti-value', attributes: {}, children: [value] })),
  });
  const mapping = (...keys: string[]): XmlNode => ({
    tagName: 'qti-mapping',
    attributes: { 'default-value': '0' },
    children: keys.map((key) => ({
      tagName: 'qti-map-entry',
      attributes: { 'map-key': key, 'mapped-value': '1' },
      children: [],
    })),
  });

  /** The correct-pairing selects, one per gap in content order */
  const correctSelects = () => {
    const fieldset = Array.from(container.querySelectorAll('fieldset'))
      .find((f) => f.querySelector('legend')?.textContent === 'Correct pairings')!;
    return Array.from(fieldset.querySelectorAll('select'));
  };
  const labelled = (label: string) =>
    container.querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`)!;
  const pick = (select: HTMLSelectElement, value: string) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!;
    act(() => {
      setter.call(select, value);
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
  };

  it('reads a correct pair separated by more than one space', () => {
    render([correctResponse('A  G1')]);
    expect(correctSelects()[0].value).toBe('A');
  });

  it('keeps that pair when another gap\'s answer changes', () => {
    const onUpdate = render([correctResponse('A  G1')]);
    pick(correctSelects()[1], 'B');
    const declaration = onUpdate.mock.calls[onUpdate.mock.calls.length - 1][2]!;
    expect(getCorrectValues(declaration)).toEqual(['A G1', 'B G2']);
  });

  it('reads a mapping key separated by more than one space', () => {
    render([mapping('A  G1')]);
    expect(labelled('Mapping 1 choice').value).toBe('A');
    expect(labelled('Mapping 1 gap').value).toBe('G1');
  });

  it('flags both selects of a mapping with no key', () => {
    const noKey = mapping('A G1');
    delete (noKey.children[0] as XmlNode).attributes['map-key'];
    render([noKey]);
    for (const label of ['Mapping 1 choice', 'Mapping 1 gap']) {
      expect(labelled(label).getAttribute('aria-invalid')).toBe('true');
      expect(document.getElementById(labelled(label).getAttribute('aria-describedby')!)?.textContent)
        .toBe('Mapping 1 pair is missing.');
    }
  });
});
