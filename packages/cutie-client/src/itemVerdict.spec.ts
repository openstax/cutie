/* spell-checker: ignore hottext */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type MountedItem, mountItem } from './mountItem.js';
import { getVerdict } from './transformer/handlers/evaluation/index.js';
import { announce } from './utils/liveRegion.js';

vi.mock('./utils/liveRegion.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('./utils/liveRegion.js')>();
  return { ...original, announce: vi.fn(original.announce) };
});

function itemXml(declarations: string, body: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="item" title="Item">
  ${declarations}
  <qti-item-body>${body}</qti-item-body>
</qti-assessment-item>`;
}

function declaration(identifier: string, cardinality: string, baseType: string, values: string[], extra = ''): string {
  const defaults = values.map((value) => `<qti-value>${value}</qti-value>`).join('');
  return `<qti-response-declaration identifier="${identifier}" cardinality="${cardinality}" base-type="${baseType}">
    <qti-default-value>${defaults}</qti-default-value>${extra}
  </qti-response-declaration>`;
}

function q<T extends HTMLElement = HTMLElement>(root: HTMLElement, selector: string): T {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error(`No element matches ${selector}`);
  return el;
}

describe('getVerdict', () => {
  it.each(['correct', 'incorrect', 'partial'])('reads data-cutie-evaluation="%s"', (value) => {
    const el = document.createElement('qti-item-body');
    el.setAttribute('data-cutie-evaluation', value);
    expect(getVerdict(el)).toBe(value);
  });

  it('returns null when absent or unrecognized', () => {
    const el = document.createElement('qti-item-body');
    expect(getVerdict(el)).toBeNull();
    el.setAttribute('data-cutie-evaluation', 'bogus');
    expect(getVerdict(el)).toBeNull();
  });
});

describe('verdicts on the item as a whole', () => {
  let container: HTMLElement;
  let mounted: MountedItem | null;

  const mount = (xml: string): MountedItem => {
    mounted = mountItem(container, xml);
    return mounted;
  };

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    mounted = null;
    vi.mocked(announce).mockClear();
  });

  afterEach(() => {
    mounted?.unmount();
    container.remove();
  });

  describe('the verdict of a finished attempt', () => {
    const verdictXml = (verdict: string) => itemXml(
      declaration('R1', 'single', 'string', ['Lyon']),
      '<p>Capital: <qti-text-entry-interaction response-identifier="R1"/></p>',
    ).replace('<qti-item-body>', `<qti-item-body data-cutie-evaluation="${verdict}">`);

    it.each([
      ['correct', 'correct', 'Correct'],
      ['incorrect', 'incorrect', 'Incorrect'],
      ['partial', 'info', 'Partially correct'],
    ])('leads the item as a feedback block when %s', (verdict, feedbackType, text) => {
      mount(verdictXml(verdict));
      const block = q(container, '.cutie-item-verdict');

      expect(container.firstElementChild).toBe(block);
      expect(block.dataset.feedbackType).toBe(feedbackType);
      expect(block.querySelector(`.cutie-feedback-icon--${verdict}`)).not.toBeNull();
      // The text states the verdict, so the icon has no label of its own
      expect(block.querySelector('.cutie-feedback-sr-text')).toBeNull();
      expect(block.textContent).toBe(text);
    });

    it('is announced when it arrives, not when the attempt is resumed', () => {
      const item = mount(verdictXml('partial'));
      expect(announce).not.toHaveBeenCalled();

      item.update(verdictXml('partial'));
      expect(announce).toHaveBeenCalledTimes(1);
      // A sentence, so it doesn't run into what is announced after it
      expect(announce).toHaveBeenCalledWith(expect.anything(), 'Partially correct.');
    });

    it('points to the feedback, instead of reading it out, when only the verdict is shown', () => {
      const xml = itemXml(
        declaration('R1', 'single', 'string', ['Lyon']),
        `<p>Capital: <qti-text-entry-interaction response-identifier="R1"/></p>
         <qti-feedback-block outcome-identifier="FEEDBACK" identifier="X" show-hide="show"><p>Paris is the capital.</p></qti-feedback-block>`,
      ).replace('<qti-item-body>', '<qti-item-body data-cutie-evaluation="incorrect">');
      const item = mount(xml);
      item.update(xml.replace('identifier="X"', 'identifier="Y"'));
      expect(announce).toHaveBeenCalledTimes(1);
      expect(announce).toHaveBeenCalledWith(expect.anything(), 'Incorrect. Feedback is shown in the question.');
    });

    it('points to the marked correct answers, instead of reading out the feedback, when they are shown', () => {
      const xml = itemXml(
        declaration('R1', 'single', 'string', ['Lyon'], '<qti-correct-response><qti-value>Paris</qti-value></qti-correct-response>'),
        `<p>Capital: <qti-text-entry-interaction response-identifier="R1"/></p>
         <qti-feedback-block outcome-identifier="FEEDBACK" identifier="X" show-hide="show"><p>Paris is the capital.</p></qti-feedback-block>`,
      ).replace('<qti-item-body>', '<qti-item-body data-cutie-evaluation="incorrect">');
      const item = mount(xml);
      item.update(xml.replace('identifier="X"', 'identifier="Y"'));
      expect(announce).toHaveBeenCalledTimes(1);
      expect(announce).toHaveBeenCalledWith(expect.anything(), 'Incorrect. Correct answers are marked in the question.');
      // The feedback stays on the page
      expect(container.textContent).toContain('Paris is the capital.');
    });

    it('is not drawn or announced without an item verdict', () => {
      const xml = verdictXml('incorrect').replace('<qti-item-body data-cutie-evaluation="incorrect">', '<qti-item-body>');
      const item = mount(xml);
      item.update(xml);
      expect(container.querySelector('.cutie-item-verdict')).toBeNull();
      expect(announce).not.toHaveBeenCalled();
    });
  });

  describe('the retry message of a fresh try', () => {
    const retryXml = (verdict: string) => itemXml(
      '<qti-response-declaration identifier="R1" cardinality="single" base-type="identifier"/>',
      `<qti-choice-interaction response-identifier="R1" max-choices="1">
        <qti-simple-choice identifier="A">A</qti-simple-choice>
      </qti-choice-interaction>`,
    ).replace(
      '<qti-item-body>',
      `<qti-item-body data-cutie-evaluation="${verdict}" data-cutie-retry-message="That wasn't quite right. Tries remaining: 2">`,
    );

    it('leads the item with the verdict in words, then the retry message', () => {
      mount(retryXml('incorrect'));
      const block = q(container, '.cutie-item-verdict');

      expect(container.firstElementChild).toBe(block);
      expect(block.dataset.feedbackType).toBe('incorrect');
      expect(block.querySelector('.cutie-item-verdict__label')!.textContent).toBe('Incorrect.');
      expect(block.querySelector('p')!.textContent).toBe('Incorrect. That wasn\'t quite right. Tries remaining: 2');
      // The words carry the verdict, so the icon is decorative
      expect(block.querySelector('.cutie-feedback-sr-text')).toBeNull();
    });

    it('tells a partially correct try apart by more than its icon', () => {
      mount(retryXml('partial'));
      const block = q(container, '.cutie-item-verdict');

      expect(block.dataset.feedbackType).toBe('info');
      expect(block.querySelector('.cutie-feedback-icon--partial')).not.toBeNull();
      expect(block.querySelector('.cutie-item-verdict__label')!.textContent).toBe('Partially correct.');
    });

    it('shows the verdict when the retry message is empty', () => {
      mount(retryXml('partial').replace(/data-cutie-retry-message="[^"]*"/, 'data-cutie-retry-message=""'));
      const block = q(container, '.cutie-item-verdict');

      expect(block.querySelector('p')!.textContent).toBe('Partially correct');
      expect(block.querySelector('.cutie-feedback-sr-text')).toBeNull();
    });

    it('is announced with its verdict when it arrives, not when the attempt is resumed', () => {
      const item = mount(retryXml('partial'));
      expect(announce).not.toHaveBeenCalled();

      item.update(retryXml('partial'));
      expect(announce).toHaveBeenCalledTimes(1);
      expect(announce).toHaveBeenCalledWith(
        expect.anything(),
        'Partially correct: That wasn\'t quite right. Tries remaining: 2',
      );
    });
  });
});
