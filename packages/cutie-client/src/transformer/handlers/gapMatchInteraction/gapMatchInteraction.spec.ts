import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ItemStateImpl } from '../../../state/itemState.js';
import { plainResponses } from '../../../testing/plainValues.js';
import { announce } from '../../../utils/liveRegion.js';
import { createIdScope } from '../../idScope.js';
import { registry } from '../../registry.js';
import type { TransformContext } from '../../types.js';

vi.mock('../../../utils/liveRegion.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../../utils/liveRegion.js')>();
  return { ...original, announce: vi.fn(original.announce) };
});

// Side-effect import to register the handlers (includes gap handler)
import './index.js';

/**
 * Declares every response the fixture binds, with the given cardinality. The
 * declarations go last, so one the fixture writes itself is the one read.
 */
function createQtiDocument(interactionHtml: string, cardinality = 'multiple'): Document {
  const html = `
    <html>
      <body>
        <qti-item-body>${interactionHtml}</qti-item-body>
      </body>
    </html>
  `;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  for (const interaction of doc.querySelectorAll('[response-identifier]')) {
    const declaration = doc.createElement('qti-response-declaration');
    declaration.setAttribute('identifier', interaction.getAttribute('response-identifier')!);
    declaration.setAttribute('cardinality', cardinality);
    declaration.setAttribute('base-type', 'directedPair');
    doc.body.appendChild(declaration);
  }
  return doc;
}

function transformInteraction(
  doc: Document,
  itemState: ItemStateImpl,
  contextOverrides?: Partial<TransformContext>
): DocumentFragment {
  const interaction = doc.querySelector('qti-gap-match-interaction')!;

  const context: TransformContext = {
    ids: createIdScope('t'),
    itemState,
    transformNode: (el: Element): DocumentFragment => {
      const frag = document.createDocumentFragment();
      const handler = registry.getAll().find((r) => r.handler.canHandle(el));
      if (handler) {
        frag.appendChild(handler.handler.transform(el, context));
      } else {
        const clone = document.createElement(el.tagName);
        for (const attr of Array.from(el.attributes)) {
          clone.setAttribute(attr.name, attr.value);
        }
        clone.appendChild(context.transformChildren!(el));
        frag.appendChild(clone);
      }
      return frag;
    },
    transformChildren: (el: Element): DocumentFragment => {
      const frag = document.createDocumentFragment();
      for (const child of Array.from(el.childNodes)) {
        if (child.nodeType === Node.ELEMENT_NODE) {
          frag.appendChild(context.transformNode!(child as Element));
        } else {
          frag.appendChild(child.cloneNode(true));
        }
      }
      return frag;
    },
    ...contextOverrides,
  };

  const handler = registry.getAll().find((r) => r.handler.canHandle(interaction));
  return handler!.handler.transform(interaction, context);
}

const BASIC_GAP_MATCH_QTI = `
  <qti-gap-match-interaction response-identifier="R1" max-associations="0">
    <qti-gap-text identifier="C1" match-max="1">Choice 1</qti-gap-text>
    <qti-gap-text identifier="C2" match-max="1">Choice 2</qti-gap-text>
    <p>Fill in the <qti-gap identifier="G1"></qti-gap> and <qti-gap identifier="G2"></qti-gap></p>
  </qti-gap-match-interaction>
`;

function dragEvent(type: string, dataTransfer: object): DragEvent {
  const event = new Event(type, { bubbles: true, cancelable: true }) as DragEvent;
  Object.defineProperty(event, 'dataTransfer', { value: dataTransfer });
  return event;
}

/** A fake drag data store that records what a dragstart puts in it. */
function fakeDataTransfer() {
  const calls: { method: 'clearData' | 'setData'; type?: string; value?: string }[] = [];
  return {
    calls,
    clearData(type?: string) { calls.push({ method: 'clearData', type }); },
    setData(type: string, value: string) { calls.push({ method: 'setData', type, value }); },
  };
}

/** A native drag from source to target: dragstart, drop, then dragend. */
function drag(source: HTMLElement, target: HTMLElement): void {
  const dataTransfer = fakeDataTransfer();
  source.dispatchEvent(dragEvent('dragstart', dataTransfer));
  target.dispatchEvent(dragEvent('drop', dataTransfer));
  source.dispatchEvent(dragEvent('dragend', dataTransfer));
}

describe('gapMatchInteraction', () => {
  let itemState: ItemStateImpl;

  beforeEach(() => {
    itemState = new ItemStateImpl();
  });

  describe('error handling', () => {
    it('renders error element when response-identifier is missing', () => {
      const doc = createQtiDocument(`
        <qti-gap-match-interaction>
          <qti-gap-text identifier="C1" match-max="1">Choice 1</qti-gap-text>
          <p>Fill in the <qti-gap identifier="G1"></qti-gap></p>
        </qti-gap-match-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      expect(container.querySelector('.cutie-error-display')).not.toBeNull();
      expect(container.querySelector('.cutie-gap-match-interaction')).toBeNull();
    });
  });

  describe('basic rendering', () => {
    it('creates container with choices and content areas', () => {
      const doc = createQtiDocument(BASIC_GAP_MATCH_QTI);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const interaction = container.querySelector('.cutie-gap-match-interaction')!;
      expect(interaction).not.toBeNull();
      expect(interaction.getAttribute('data-response-identifier')).toBe('R1');
      expect(interaction.getAttribute('role')).toBe('group');

      const choicesContainer = container.querySelector('.cutie-gap-match-choices')!;
      expect(choicesContainer).not.toBeNull();
      expect(choicesContainer.getAttribute('role')).toBe('listbox');

      const choices = choicesContainer.querySelectorAll('.cutie-gap-text');
      expect(choices.length).toBe(2);
      expect(choices[0].textContent).toBe('Choice 1');
      expect(choices[1].textContent).toBe('Choice 2');

      const gaps = container.querySelectorAll('.cutie-gap');
      expect(gaps.length).toBe(2);

      const contentContainer = container.querySelector('.cutie-gap-match-content')!;
      expect(contentContainer).not.toBeNull();
    });
  });

  describe('constraint text rendering', () => {
    it('does not render constraint text when min-associations is absent', () => {
      const doc = createQtiDocument(BASIC_GAP_MATCH_QTI);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      expect(container.querySelector('.cutie-constraint-text')).toBeNull();
    });

    it('renders "Fill at least N gap(s)." when min-associations > 0', () => {
      const doc = createQtiDocument(`
        <qti-gap-match-interaction response-identifier="R1" min-associations="2" max-associations="0">
          <qti-gap-text identifier="C1" match-max="1">Choice 1</qti-gap-text>
          <qti-gap-text identifier="C2" match-max="1">Choice 2</qti-gap-text>
          <p>Fill in the <qti-gap identifier="G1"></qti-gap> and <qti-gap identifier="G2"></qti-gap></p>
        </qti-gap-match-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const constraintEl = container.querySelector('.cutie-constraint-text');
      expect(constraintEl).not.toBeNull();
      expect(constraintEl!.textContent).toBe('Fill at least 2 gaps.');
    });

    it('renders "Fill between N and M gaps." when both min and max set', () => {
      const doc = createQtiDocument(`
        <qti-gap-match-interaction response-identifier="R1" min-associations="1" max-associations="3">
          <qti-gap-text identifier="C1" match-max="1">Choice 1</qti-gap-text>
          <qti-gap-text identifier="C2" match-max="1">Choice 2</qti-gap-text>
          <p>Fill in the <qti-gap identifier="G1"></qti-gap> and <qti-gap identifier="G2"></qti-gap></p>
        </qti-gap-match-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const constraintEl = container.querySelector('.cutie-constraint-text');
      expect(constraintEl).not.toBeNull();
      expect(constraintEl!.textContent).toBe('Fill between 1 and 3 gaps.');
    });

    it('sets aria-describedby on container linking to constraint text', () => {
      const doc = createQtiDocument(`
        <qti-gap-match-interaction response-identifier="R1" min-associations="1">
          <qti-gap-text identifier="C1" match-max="1">Choice 1</qti-gap-text>
          <p>Fill in the <qti-gap identifier="G1"></qti-gap></p>
        </qti-gap-match-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const gapMatchContainer = container.querySelector('.cutie-gap-match-interaction')!;
      const constraintEl = container.querySelector('.cutie-constraint-text')!;
      expect(gapMatchContainer.getAttribute('aria-describedby')).toContain(constraintEl.id);
    });
  });

  describe('accessor validation', () => {
    it('returns valid:true when no min-associations constraint', () => {
      const doc = createQtiDocument(BASIC_GAP_MATCH_QTI);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const result = itemState.collectAll();
      expect(result.valid).toBe(true);
    });

    it('returns valid:false when min-associations constraint is not met', () => {
      const doc = createQtiDocument(`
        <qti-gap-match-interaction response-identifier="R1" min-associations="1">
          <qti-gap-text identifier="C1" match-max="1">Choice 1</qti-gap-text>
          <p>Fill in the <qti-gap identifier="G1"></qti-gap></p>
        </qti-gap-match-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      // No gaps filled
      const result = itemState.collectAll();
      expect(result.valid).toBe(false);
      expect(result.invalidCount).toBe(1);
    });

    it('sets aria-invalid on container when invalid', () => {
      const doc = createQtiDocument(`
        <qti-gap-match-interaction response-identifier="R1" min-associations="1">
          <qti-gap-text identifier="C1" match-max="1">Choice 1</qti-gap-text>
          <p>Fill in the <qti-gap identifier="G1"></qti-gap></p>
        </qti-gap-match-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      itemState.collectAll();

      const gapMatchContainer = container.querySelector('.cutie-gap-match-interaction')!;
      expect(gapMatchContainer.getAttribute('aria-invalid')).toBe('true');

      const constraintEl = container.querySelector('.cutie-constraint-text')!;
      expect(constraintEl.classList.contains('cutie-constraint-error')).toBe(true);
    });
  });

  describe('cleanup', () => {
    it('registers a cleanup callback via onCleanup', () => {
      const doc = createQtiDocument(BASIC_GAP_MATCH_QTI);
      const cleanupFn = vi.fn();

      transformInteraction(doc, itemState, {
        onCleanup: (cb) => cleanupFn(cb),
      });

      expect(cleanupFn).toHaveBeenCalledWith(expect.any(Function));
    });
  });

  describe('disabled state', () => {
    it('adds disabled class when interactions are disabled', () => {
      const doc = createQtiDocument(BASIC_GAP_MATCH_QTI);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      itemState.setInteractionState('disabled');

      const gapMatchContainer = container.querySelector('.cutie-gap-match-interaction')!;
      expect(gapMatchContainer.classList.contains('cutie-gap-match-interaction--disabled')).toBe(true);
    });

    it('removes disabled class when interactions are re-enabled', () => {
      const doc = createQtiDocument(BASIC_GAP_MATCH_QTI);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      itemState.setInteractionState('disabled');
      itemState.setInteractionState('enabled');

      const gapMatchContainer = container.querySelector('.cutie-gap-match-interaction')!;
      expect(gapMatchContainer.classList.contains('cutie-gap-match-interaction--disabled')).toBe(false);
    });

    it('keeps every token and gap from being dragged while a submission is pending, then restores them', () => {
      const doc = createQtiDocument(`
        <qti-response-declaration identifier="R1" cardinality="multiple" base-type="directedPair">
          <qti-default-value><qti-value>C1 G1</qti-value></qti-default-value>
        </qti-response-declaration>
        ${BASIC_GAP_MATCH_QTI}
      `);
      const container = document.createElement('div');
      container.appendChild(transformInteraction(doc, itemState));
      const tokens = () => Array.from(container.querySelectorAll<HTMLElement>('.cutie-gap-text'));
      const filledGap = () => container.querySelector<HTMLElement>('.cutie-gap[data-identifier="G1"]')!;
      const dragPrevented = (element: HTMLElement) => {
        const event = new Event('dragstart', { bubbles: true, cancelable: true });
        element.dispatchEvent(event);
        return event.defaultPrevented;
      };
      const draggable = () => tokens().map((token) => token.getAttribute('draggable'));
      const enabledDraggable = draggable();
      expect(enabledDraggable).toContain('true');

      // Pending (from enabled, and from read only, which leaves read only too)
      for (const from of ['enabled', 'readonly'] as const) {
        itemState.setInteractionState(from);
        itemState.setInteractionState('disabled');
        expect(tokens().some((token) => token.getAttribute('draggable') === 'true')).toBe(false);
        expect(tokens().some((token) => token.getAttribute('aria-disabled') === 'false')).toBe(false);
        expect(tokens().every(dragPrevented)).toBe(true);
        expect(dragPrevented(filledGap())).toBe(true);
      }

      // Enabled again: each token as it was (an exhausted one stays non-draggable)
      itemState.setInteractionState('enabled');
      expect(draggable()).toEqual(enabledDraggable);
      expect(tokens().filter((token) => token.getAttribute('draggable') === 'true').every((token) => !dragPrevented(token))).toBe(true);
    });
  });

  describe('QTI shared vocabulary', () => {
    it('passes source classes through to the container', () => {
      const doc = createQtiDocument(`
        <qti-gap-match-interaction response-identifier="R1" class="qti-choices-bottom">
          <qti-gap-text identifier="C1" match-max="1">Choice 1</qti-gap-text>
          <p>Fill in the <qti-gap identifier="G1"></qti-gap></p>
        </qti-gap-match-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const interaction = container.querySelector('.cutie-gap-match-interaction')!;
      expect(interaction.classList.contains('qti-choices-bottom')).toBe(true);
    });

    it('adds no QTI vocabulary classes to a plain interaction', () => {
      const doc = createQtiDocument(BASIC_GAP_MATCH_QTI);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const interaction = container.querySelector('.cutie-gap-match-interaction')!;
      const hasQtiVocab = Array.from(interaction.classList).some((c) => c.startsWith('qti-'));
      expect(hasQtiVocab).toBe(false);
    });

    it('applies data-choices-container-width to the word bank', () => {
      const doc = createQtiDocument(`
        <qti-gap-match-interaction response-identifier="R1" data-choices-container-width="480">
          <qti-gap-text identifier="C1" match-max="1">Choice 1</qti-gap-text>
          <p>Fill in the <qti-gap identifier="G1"></qti-gap></p>
        </qti-gap-match-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const tray = container.querySelector('.cutie-gap-match-choices') as HTMLElement;
      expect(tray.style.width).toBe('480px');
    });

    it('ignores an invalid data-choices-container-width', () => {
      const doc = createQtiDocument(`
        <qti-gap-match-interaction response-identifier="R1" data-choices-container-width="wide">
          <qti-gap-text identifier="C1" match-max="1">Choice 1</qti-gap-text>
          <p>Fill in the <qti-gap identifier="G1"></qti-gap></p>
        </qti-gap-match-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const tray = container.querySelector('.cutie-gap-match-choices') as HTMLElement;
      expect(tray.style.width).toBe('');
    });
  });

  describe('match-group and layout', () => {
    // Content laid out with the QTI layout grid, each choice's match-group
    // naming the gap in its own column.
    const LAYOUT_COLUMNS_QTI = `
      <qti-gap-match-interaction response-identifier="R1">
        <qti-gap-text identifier="ACT1" match-max="1" match-group="GA1">Action 1</qti-gap-text>
        <qti-gap-text identifier="ACT2" match-max="1" match-group="GA1">Action 2</qti-gap-text>
        <qti-gap-text identifier="PAR1" match-max="1" match-group="GP1">Parameter 1</qti-gap-text>
        <div class="qti-layout-row">
          <div class="qti-layout-col6"><p>Actions<qti-gap identifier="GA1"></qti-gap></p></div>
          <div class="qti-layout-col6"><p>Parameters<qti-gap identifier="GP1"></qti-gap></p></div>
        </div>
      </qti-gap-match-interaction>
    `;

    function transformToContainer(qti: string): HTMLElement {
      const doc = createQtiDocument(qti);
      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      return container;
    }

    it('preserves the authored qti-layout-row wrapper around the columns', () => {
      const container = transformToContainer(LAYOUT_COLUMNS_QTI);

      const row = container.querySelector('.cutie-gap-match-content > .qti-layout-row');
      expect(row).not.toBeNull();
      expect(row!.querySelectorAll(':scope > .qti-layout-col6').length).toBe(2);
    });

    it('renders one word bank per column, each with one tabbable choice', () => {
      const container = transformToContainer(LAYOUT_COLUMNS_QTI);

      const banks = container.querySelectorAll('.cutie-gap-match-choices--group');
      expect(banks.length).toBe(2);
      const ids = Array.from(banks).map((bank) =>
        Array.from(bank.querySelectorAll('.cutie-gap-text')).map((b) => b.getAttribute('data-identifier'))
      );
      expect(ids).toEqual([['ACT1', 'ACT2'], ['PAR1']]);
      banks.forEach((bank) => {
        expect(bank.querySelectorAll('.cutie-gap-text[tabindex="0"]').length).toBe(1);
      });
    });

    it('exposes only the gaps a choice may fill to the tab order when it is selected', () => {
      const container = transformToContainer(LAYOUT_COLUMNS_QTI);
      document.body.appendChild(container);

      try {
        const actionChoice = container.querySelector<HTMLElement>('.cutie-gap-text[data-identifier="ACT1"]')!;
        const actionGap = container.querySelector<HTMLElement>('.cutie-gap[data-identifier="GA1"]')!;
        const parameterGap = container.querySelector<HTMLElement>('.cutie-gap[data-identifier="GP1"]')!;

        // Before selection, no empty gap is in the tab order.
        expect(actionGap.hasAttribute('tabindex')).toBe(false);
        expect(parameterGap.hasAttribute('tabindex')).toBe(false);

        actionChoice.click();

        // Only the gap the choice's match-group names becomes focusable.
        expect(actionGap.getAttribute('tabindex')).toBe('0');
        expect(parameterGap.hasAttribute('tabindex')).toBe(false);
      } finally {
        container.remove();
      }
    });

    it('removes all gaps from the tab order when the selection is cleared', () => {
      const container = transformToContainer(LAYOUT_COLUMNS_QTI);
      document.body.appendChild(container);

      try {
        const actionChoice = container.querySelector<HTMLElement>('.cutie-gap-text[data-identifier="ACT1"]')!;
        const actionGap = container.querySelector<HTMLElement>('.cutie-gap[data-identifier="GA1"]')!;

        actionChoice.click();
        expect(actionGap.getAttribute('tabindex')).toBe('0');

        // Toggling the same choice off clears the selection.
        actionChoice.click();
        expect(actionGap.hasAttribute('tabindex')).toBe(false);
      } finally {
        container.remove();
      }
    });

    it('returns a picked-up choice when clicking the word bank background', () => {
      const container = transformToContainer(LAYOUT_COLUMNS_QTI);
      document.body.appendChild(container);

      try {
        const choiceBtn = container.querySelector<HTMLElement>('.cutie-gap-text[data-identifier="ACT1"]')!;
        const gap = container.querySelector<HTMLElement>('.cutie-gap[data-identifier="GA1"]')!;

        choiceBtn.click();
        gap.click();
        expect(gap.classList.contains('cutie-gap--filled')).toBe(true);

        // Pick the choice back up, then click the bank background to return it.
        gap.click();
        container.querySelector<HTMLElement>('.cutie-gap-match-choices--group')!.click();
        expect(gap.classList.contains('cutie-gap--filled')).toBe(false);
      } finally {
        container.remove();
      }
    });
  });

  describe('keyboard', () => {
    // G1 holds C1; G2 is empty
    const FILLED_QTI = `
      <qti-response-declaration identifier="R1" cardinality="multiple" base-type="directedPair">
        <qti-default-value><qti-value>C1 G1</qti-value></qti-default-value>
      </qti-response-declaration>
      ${BASIC_GAP_MATCH_QTI}
    `;
    let container: HTMLElement;
    const gap = (id: string) => container.querySelector<HTMLElement>(`.cutie-gap[data-identifier="${id}"]`)!;
    const choice = (id: string) => container.querySelector<HTMLElement>(`.cutie-gap-text[data-identifier="${id}"]`)!;
    const press = (element: HTMLElement, key: string) => {
      element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    };

    beforeEach(() => {
      container = document.createElement('div');
      container.appendChild(transformInteraction(createQtiDocument(FILLED_QTI), itemState));
      document.body.appendChild(container);
    });

    afterEach(() => {
      container.remove();
    });

    it('makes filled gaps tab stops while nothing is selected, and marks empty ones disabled', () => {
      expect(gap('G1').getAttribute('tabindex')).toBe('0');
      expect(gap('G1').getAttribute('aria-disabled')).toBe('false');
      expect(gap('G2').hasAttribute('tabindex')).toBe(false);
      expect(gap('G2').getAttribute('aria-disabled')).toBe('true');
    });

    it('keeps the gap a choice was picked up from as a tab stop', () => {
      gap('G1').focus();
      press(gap('G1'), 'Enter');
      expect(gap('G1').getAttribute('tabindex')).toBe('0');
      expect(gap('G2').getAttribute('tabindex')).toBe('0');
      expect(gap('G2').getAttribute('aria-disabled')).toBe('false');
    });

    it('marks the held choice with aria-selected, not aria-pressed', () => {
      press(choice('C2'), 'Enter');
      expect(choice('C2').getAttribute('aria-selected')).toBe('true');
      expect(choice('C1').getAttribute('aria-selected')).toBe('false');
      expect(container.querySelector('[aria-pressed]')).toBeNull();
      press(choice('C2'), 'Escape');
      expect(choice('C2').getAttribute('aria-selected')).toBe('false');
    });

    it('moves focus to the returned choice in its bank on Backspace', () => {
      gap('G1').focus();
      press(gap('G1'), 'Backspace');
      expect(gap('G1').classList.contains('cutie-gap--filled')).toBe(false);
      expect(gap('G1').hasAttribute('tabindex')).toBe(false);
      expect(document.activeElement).toBe(choice('C1'));
      expect(choice('C1').getAttribute('tabindex')).toBe('0');
      expect(choice('C2').getAttribute('tabindex')).toBe('-1');
    });

    it('returns focus to the bank choice on Escape from a gap that is no longer a tab stop', () => {
      press(choice('C2'), 'Enter');
      gap('G2').focus();
      press(gap('G2'), 'Escape');
      expect(choice('C2').getAttribute('aria-selected')).toBe('false');
      expect(document.activeElement).toBe(choice('C2'));
    });

    it('returns focus to the gap a choice was picked up from on Escape', () => {
      press(gap('G1'), 'Enter');
      gap('G2').focus();
      press(gap('G2'), 'Escape');
      expect(document.activeElement).toBe(gap('G1'));
      expect(gap('G1').classList.contains('cutie-gap--selected')).toBe(false);
    });

    it('keeps focus on a filled gap on Escape', () => {
      gap('G1').focus();
      press(gap('G1'), 'Enter');
      press(gap('G1'), 'Escape');
      expect(document.activeElement).toBe(gap('G1'));
    });

    it('moves a dragged choice and drops the emptied gap\'s tab stop', () => {
      const bank = container.querySelector<HTMLElement>('.cutie-gap-match-choices')!;
      // Pick up C1 from G1, then drag G1 to the word bank
      gap('G1').click();
      expect(gap('G1').classList.contains('cutie-gap--selected')).toBe(true);
      drag(gap('G1'), bank);
      expect(gap('G1').classList.contains('cutie-gap--filled')).toBe(false);
      expect(gap('G1').classList.contains('cutie-gap--selected')).toBe(false);
      // The emptied gap is no longer a tab stop
      expect(gap('G1').hasAttribute('tabindex')).toBe(false);

      // Pick up C1 again from G1, then drag G1 to G2
      drag(choice('C1'), gap('G1'));
      gap('G1').click();
      drag(gap('G1'), gap('G2'));
      expect(gap('G2').getAttribute('data-choice-identifier')).toBe('C1');
      expect(gap('G1').classList.contains('cutie-gap--selected')).toBe(false);
      expect(gap('G1').hasAttribute('tabindex')).toBe(false);
    });

    it('leaves no gap focusable while disabled, and restores the tab stops when enabled again', () => {
      itemState.setInteractionState('disabled');
      expect(container.querySelectorAll('.cutie-gap[tabindex]').length).toBe(0);
      expect(gap('G1').getAttribute('aria-disabled')).toBe('true');
      itemState.setInteractionState('readonly');
      itemState.setInteractionState('enabled');
      expect(gap('G1').getAttribute('tabindex')).toBe('0');
      expect(gap('G2').hasAttribute('tabindex')).toBe(false);
    });
  });

  describe('drag and drop', () => {
    // G1 holds C1; G2 is empty
    const FILLED_QTI = `
      <qti-response-declaration identifier="R1" cardinality="multiple" base-type="directedPair">
        <qti-default-value><qti-value>C1 G1</qti-value></qti-default-value>
      </qti-response-declaration>
      ${BASIC_GAP_MATCH_QTI}
    `;
    const containers: HTMLElement[] = [];
    const render = (qti = FILLED_QTI): HTMLElement => {
      const container = document.createElement('div');
      container.appendChild(transformInteraction(createQtiDocument(qti), itemState));
      document.body.appendChild(container);
      containers.push(container);
      return container;
    };
    const gapIn = (container: HTMLElement, id: string) =>
      container.querySelector<HTMLElement>(`.cutie-gap[data-identifier="${id}"]`)!;
    const choiceIn = (container: HTMLElement, id: string) =>
      container.querySelector<HTMLElement>(`.cutie-gap-text[data-identifier="${id}"]`)!;
    const bankIn = (container: HTMLElement) =>
      container.querySelector<HTMLElement>('.cutie-gap-match-choices')!;
    const dragOver = (target: HTMLElement): boolean => {
      const event = dragEvent('dragover', {});
      target.dispatchEvent(event);
      return event.defaultPrevented;
    };
    const response = (id = 'R1') => plainResponses(itemState.collectAll().responses)[id];

    afterEach(() => {
      containers.splice(0).forEach((el) => el.remove());
    });

    it('puts no text, link or ids in the drag data', () => {
      const container = render();
      const choice = choiceIn(container, 'C2');
      const fromBank = fakeDataTransfer();
      choice.dispatchEvent(dragEvent('dragstart', fromBank));
      choice.dispatchEvent(dragEvent('dragend', {}));

      const gap = gapIn(container, 'G1');
      const fromGap = fakeDataTransfer();
      gap.dispatchEvent(dragEvent('dragstart', fromGap));
      gap.dispatchEvent(dragEvent('dragend', {}));

      for (const { calls } of [fromBank, fromGap]) {
        expect(calls.length).toBeGreaterThan(0);
        const types = calls.map((call) => call.type);
        expect(types).not.toContain('text/plain');
        expect(types).not.toContain('text/uri-list');
        for (const { value = '' } of calls) {
          expect(value).not.toMatch(/C1|C2|G1/);
        }
      }
    });

    it('ignores a drop that did not start in this interaction', () => {
      const container = render();

      // A drop with no tracked drag
      gapIn(container, 'G2').dispatchEvent(dragEvent('drop', {}));
      bankIn(container).dispatchEvent(dragEvent('drop', {}));

      expect(response()).toEqual(['C1 G1']);
      expect(gapIn(container, 'G1').getAttribute('data-choice-identifier')).toBe('C1');
      expect(gapIn(container, 'G2').classList.contains('cutie-gap--filled')).toBe(false);
    });

    it('does not offer a gap to a drag that did not start in this interaction', () => {
      const container = render();
      expect(dragOver(gapIn(container, 'G2'))).toBe(false);
      expect(gapIn(container, 'G2').classList.contains('cutie-gap--drag-over')).toBe(false);
    });

    it('offers the word bank only to a choice dragged out of a gap', () => {
      const container = render();
      const bank = bankIn(container);

      // Untracked drag
      expect(dragOver(bank)).toBe(false);

      // A bank choice: it has nowhere to return to
      const c2 = choiceIn(container, 'C2');
      c2.dispatchEvent(dragEvent('dragstart', fakeDataTransfer()));
      expect(dragOver(bank)).toBe(false);
      c2.dispatchEvent(dragEvent('dragend', {}));

      // A filled gap's choice
      const g1 = gapIn(container, 'G1');
      g1.dispatchEvent(dragEvent('dragstart', fakeDataTransfer()));
      expect(dragOver(bank)).toBe(true);
      g1.dispatchEvent(dragEvent('dragend', {}));
    });

    it('ignores a drag from another gap match with the same identifiers', () => {
      const a = render(BASIC_GAP_MATCH_QTI);
      const b = render(BASIC_GAP_MATCH_QTI.replace('response-identifier="R1"', 'response-identifier="R2"'));
      // jsdom doesn't share a drag between interactions; B sees a drop with no tracked drag of its own
      const source = choiceIn(a, 'C1');
      source.dispatchEvent(dragEvent('dragstart', fakeDataTransfer()));
      const dragover = dragEvent('dragover', {});
      gapIn(b, 'G1').dispatchEvent(dragover);
      gapIn(b, 'G1').dispatchEvent(dragEvent('drop', {}));
      source.dispatchEvent(dragEvent('dragend', {}));

      expect(dragover.defaultPrevented).toBe(false);
      expect(gapIn(b, 'G1').classList.contains('cutie-gap--filled')).toBe(false);
      expect(response('R2')).toBeNull();
    });
  });

  describe('max-associations reached', () => {
    const withLimit = (max: number, values: string[]) => `
      <qti-response-declaration identifier="R1" cardinality="multiple" base-type="directedPair">
        <qti-default-value>${values.map((value) => `<qti-value>${value}</qti-value>`).join('')}</qti-default-value>
      </qti-response-declaration>
      ${BASIC_GAP_MATCH_QTI.replace('max-associations="0"', `max-associations="${max}"`)}
    `;
    // One pair allowed and made: G1 holds C1; G2 is empty
    const AT_LIMIT_QTI = withLimit(1, ['C1 G1']);
    // Two pairs allowed and made: G1 holds C1, G2 holds C2
    const BOTH_FILLED_QTI = withLimit(2, ['C1 G1', 'C2 G2']);

    let container: HTMLElement;
    const render = (qti: string) => {
      container = document.createElement('div');
      container.appendChild(transformInteraction(createQtiDocument(qti), itemState));
      document.body.appendChild(container);
    };
    const gap = (id: string) => container.querySelector<HTMLElement>(`.cutie-gap[data-identifier="${id}"]`)!;
    const choice = (id: string) => container.querySelector<HTMLElement>(`.cutie-gap-text[data-identifier="${id}"]`)!;
    const press = (element: HTMLElement, key: string) => {
      element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    };
    const response = () => plainResponses(itemState.collectAll().responses).R1;

    afterEach(() => {
      container.remove();
    });

    describe('with an empty gap left', () => {
      beforeEach(() => render(AT_LIMIT_QTI));

      it('moves a choice to an empty gap by click', () => {
        // C1 is match-max 1 and already used, so this also moves an exhausted choice
        gap('G1').click();
        gap('G2').click();
        expect(response()).toEqual(['C1 G2']);
        expect(gap('G1').classList.contains('cutie-gap--filled')).toBe(false);
      });

      it('moves a choice to an empty gap by keyboard', () => {
        press(gap('G1'), 'Enter');
        press(gap('G2'), 'Enter');
        expect(response()).toEqual(['C1 G2']);
      });

      it('moves a choice to an empty gap by drag', () => {
        drag(gap('G1'), gap('G2'));
        expect(response()).toEqual(['C1 G2']);
      });

      it('offers empty gaps while a choice picked up from a gap is held', () => {
        gap('G1').click();
        expect(gap('G2').getAttribute('tabindex')).toBe('0');
        expect(gap('G2').getAttribute('aria-disabled')).toBe('false');
        expect(gap('G2').classList.contains('cutie-gap--drop-target')).toBe(true);
      });

      it('offers empty gaps while a choice is dragged from a gap', () => {
        gap('G1').dispatchEvent(dragEvent('dragstart', fakeDataTransfer()));
        expect(gap('G2').classList.contains('cutie-gap--drop-target')).toBe(true);
        const dragover = dragEvent('dragover', {});
        gap('G2').dispatchEvent(dragover);
        expect(dragover.defaultPrevented).toBe(true);
        gap('G1').dispatchEvent(dragEvent('dragend', {}));
      });

      it('still refuses an empty gap to a choice from the bank', () => {
        choice('C2').click();
        expect(gap('G2').hasAttribute('tabindex')).toBe(false);
        expect(gap('G2').getAttribute('aria-disabled')).toBe('true');
        expect(gap('G2').classList.contains('cutie-gap--drop-target')).toBe(false);

        vi.mocked(announce).mockClear();
        gap('G2').click();
        expect(response()).toEqual(['C1 G1']);
        expect(announce).toHaveBeenCalledWith(expect.anything(), 'Choice 2 cannot be placed in this gap.');

        drag(choice('C2'), gap('G2'));
        expect(response()).toEqual(['C1 G1']);
      });

      it('still replaces a filled gap with a choice from the bank', () => {
        choice('C2').click();
        gap('G1').click();
        expect(response()).toEqual(['C2 G1']);
        expect(choice('C1').classList.contains('cutie-gap-text--exhausted')).toBe(false);
      });
    });

    describe('with every gap filled', () => {
      beforeEach(() => render(BOTH_FILLED_QTI));

      it('moves a choice into a filled gap by click', () => {
        gap('G1').click();
        gap('G2').click();
        expect(response()).toEqual(['C1 G2']);
        expect(gap('G1').classList.contains('cutie-gap--filled')).toBe(false);
        expect(choice('C2').classList.contains('cutie-gap-text--exhausted')).toBe(false);
      });

      it('moves a choice into a filled gap by drag', () => {
        drag(gap('G1'), gap('G2'));
        expect(response()).toEqual(['C1 G2']);
        expect(gap('G1').classList.contains('cutie-gap--filled')).toBe(false);
        expect(choice('C2').classList.contains('cutie-gap-text--exhausted')).toBe(false);
      });
    });
  });

  describe('match-group', () => {
    // Each match-group lists the identifiers of the other side it may pair
    // with: a choice names gaps, a gap names choices
    function availableGaps(qti: string, choiceId: string): string[] {
      const container = document.createElement('div');
      container.appendChild(transformInteraction(createQtiDocument(qti), itemState));
      document.body.appendChild(container);
      try {
        container.querySelector<HTMLElement>(`.cutie-gap-text[data-identifier="${choiceId}"]`)!.click();
        return Array.from(container.querySelectorAll('.cutie-gap[tabindex="0"]')).map((gap) =>
          gap.getAttribute('data-identifier')!
        );
      } finally {
        container.remove();
      }
    }

    it('lets a choice go only in the gaps its match-group names', () => {
      const qti = `
        <qti-gap-match-interaction response-identifier="R1">
          <qti-gap-text identifier="A" match-group="G2 G3">A</qti-gap-text>
          <p><qti-gap identifier="G1"></qti-gap> <qti-gap identifier="G2"></qti-gap> <qti-gap identifier="G3"></qti-gap></p>
        </qti-gap-match-interaction>
      `;
      expect(availableGaps(qti, 'A')).toEqual(['G2', 'G3']);
    });

    it('lets a gap accept only the choices its match-group names', () => {
      const qti = `
        <qti-gap-match-interaction response-identifier="R1">
          <qti-gap-text identifier="A">A</qti-gap-text>
          <qti-gap-text identifier="B">B</qti-gap-text>
          <p><qti-gap identifier="G1" match-group="A"></qti-gap> <qti-gap identifier="G2"></qti-gap></p>
        </qti-gap-match-interaction>
      `;
      expect(availableGaps(qti, 'A')).toEqual(['G1', 'G2']);
      expect(availableGaps(qti, 'B')).toEqual(['G2']);
    });

    it('requires both sides to allow the pairing when both have a match-group', () => {
      const qti = `
        <qti-gap-match-interaction response-identifier="R1">
          <qti-gap-text identifier="A" match-group="G1 G2">A</qti-gap-text>
          <p><qti-gap identifier="G1" match-group="A"></qti-gap> <qti-gap identifier="G2" match-group="B"></qti-gap></p>
        </qti-gap-match-interaction>
      `;
      expect(availableGaps(qti, 'A')).toEqual(['G1']);
    });

    it('does not read a shared name on both sides as a pairing', () => {
      const qti = `
        <qti-gap-match-interaction response-identifier="R1">
          <qti-gap-text identifier="A" match-group="cause">A</qti-gap-text>
          <p><qti-gap identifier="G1" match-group="cause"></qti-gap></p>
        </qti-gap-match-interaction>
      `;
      expect(availableGaps(qti, 'A')).toEqual([]);
    });

    it('leaves out a default pair its match-group refuses', () => {
      const qti = `
        <qti-response-declaration identifier="R1" cardinality="multiple" base-type="directedPair">
          <qti-default-value><qti-value>A G1</qti-value><qti-value>A G2</qti-value></qti-default-value>
        </qti-response-declaration>
        <qti-gap-match-interaction response-identifier="R1" max-associations="0">
          <qti-gap-text identifier="A" match-group="G2">A</qti-gap-text>
          <p><qti-gap identifier="G1"></qti-gap> <qti-gap identifier="G2"></qti-gap></p>
        </qti-gap-match-interaction>
      `;
      const container = document.createElement('div');
      container.appendChild(transformInteraction(createQtiDocument(qti), itemState));
      expect(plainResponses(itemState.collectAll().responses).R1).toEqual(['A G2']);
    });

    it('drops a click selection\'s highlights when another choice is dragged', () => {
      const qti = `
        <qti-gap-match-interaction response-identifier="R1" max-associations="0">
          <qti-gap-text identifier="A">A</qti-gap-text>
          <qti-gap-text identifier="B" match-group="G2">B</qti-gap-text>
          <p><qti-gap identifier="G1"></qti-gap> <qti-gap identifier="G2"></qti-gap></p>
        </qti-gap-match-interaction>
      `;
      const container = document.createElement('div');
      container.appendChild(transformInteraction(createQtiDocument(qti), itemState));
      document.body.appendChild(container);
      try {
        const choice = (id: string) => container.querySelector<HTMLElement>(`.cutie-gap-text[data-identifier="${id}"]`)!;
        const highlighted = () => Array.from(container.querySelectorAll('.cutie-gap--drop-target')).map((gap) =>
          gap.getAttribute('data-identifier')
        );
        choice('A').click();
        expect(highlighted()).toEqual(['G1', 'G2']);

        choice('B').dispatchEvent(dragEvent('dragstart', fakeDataTransfer()));
        expect(highlighted()).toEqual(['G2']);
        expect(choice('A').getAttribute('aria-selected')).toBe('false');
      } finally {
        container.remove();
      }
    });
  });

  describe('separate word banks (flowing sentence, no layout columns)', () => {
    // Two sets of choices, one gap each, both gaps in ONE flowing sentence —
    // no qti-layout-col at all. Shaped like the gap-match rationale "dyad".
    const DYAD_QTI = `
      <qti-gap-match-interaction response-identifier="R1">
        <qti-gap-text identifier="A1" match-max="1" match-group="GC">Cause A</qti-gap-text>
        <qti-gap-text identifier="A2" match-max="1" match-group="GC">Cause B</qti-gap-text>
        <qti-gap-text identifier="B1" match-max="1" match-group="GE">Effect A</qti-gap-text>
        <qti-gap-text identifier="B2" match-max="1" match-group="GE">Effect B</qti-gap-text>
        <p>The station data indicate a <qti-gap identifier="GC"></qti-gap>,
           evidenced by <qti-gap identifier="GE"></qti-gap>.</p>
      </qti-gap-match-interaction>
    `;

    // One set of choices spanning two gaps, still one flowing sentence.
    // Shaped like the gap-match rationale "triad".
    const TRIAD_QTI = `
      <qti-gap-match-interaction response-identifier="R1">
        <qti-gap-text identifier="A1" match-max="1" match-group="GC">Cause A</qti-gap-text>
        <qti-gap-text identifier="B1" match-max="1" match-group="GE1 GE2">Effect A</qti-gap-text>
        <qti-gap-text identifier="B2" match-max="1" match-group="GE1 GE2">Effect B</qti-gap-text>
        <p>The station data indicate a <qti-gap identifier="GC"></qti-gap>,
           evidenced by <qti-gap identifier="GE1"></qti-gap> and
           <qti-gap identifier="GE2"></qti-gap>.</p>
      </qti-gap-match-interaction>
    `;

    // A choice restricted to a gap that accepts only it, beside unrestricted
    // choices: those fit only the other gap, so they get their own bank.
    const MIXED_QTI = `
      <qti-gap-match-interaction response-identifier="R1">
        <qti-gap-text identifier="A1" match-max="1" match-group="G1">Restricted A</qti-gap-text>
        <qti-gap-text identifier="U1" match-max="1">Unrestricted A</qti-gap-text>
        <qti-gap-text identifier="U2" match-max="1">Unrestricted B</qti-gap-text>
        <p>Fill in <qti-gap identifier="G1" match-group="A1"></qti-gap> and <qti-gap identifier="G2"></qti-gap>.</p>
      </qti-gap-match-interaction>
    `;

    function transformToContainer(qti: string): HTMLElement {
      const doc = createQtiDocument(qti);
      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      return container;
    }

    it('keeps the gaps in one flowing paragraph, uninterrupted by any layout markup', () => {
      const container = transformToContainer(DYAD_QTI);

      const paragraphs = container.querySelectorAll('.cutie-gap-match-content > p');
      expect(paragraphs.length).toBe(1);
      expect(paragraphs[0]!.querySelectorAll('.cutie-gap').length).toBe(2);
      expect(container.querySelector('.qti-layout-row')).toBeNull();
    });

    it('splits choices into a bank per gap for a dyad-shaped sentence', () => {
      const container = transformToContainer(DYAD_QTI);

      const wrapper = container.querySelector('.cutie-gap-match-choices--multi-tray')!;
      expect(wrapper).not.toBeNull();
      expect(wrapper.getAttribute('role')).toBe('group');
      expect(wrapper.classList.contains('cutie-gap-match-choices')).toBe(true);

      const groups = wrapper.querySelectorAll('.cutie-gap-match-choices--group');
      expect(groups.length).toBe(2);

      expect(groups[0]!.getAttribute('role')).toBe('listbox');
      expect(groups[0]!.getAttribute('aria-label')).toBe('Word bank 1');
      expect(groups[1]!.getAttribute('aria-label')).toBe('Word bank 2');

      const group1Ids = Array.from(groups[0]!.querySelectorAll('.cutie-gap-text')).map((el) =>
        el.getAttribute('data-identifier')
      );
      expect(group1Ids).toEqual(['A1', 'A2']);

      const group2Ids = Array.from(groups[1]!.querySelectorAll('.cutie-gap-text')).map((el) =>
        el.getAttribute('data-identifier')
      );
      expect(group2Ids).toEqual(['B1', 'B2']);
    });

    it('splits choices into banks for a triad-shaped sentence (one bank spanning two gaps)', () => {
      const container = transformToContainer(TRIAD_QTI);

      const groups = container.querySelectorAll('.cutie-gap-match-choices--group');
      expect(groups.length).toBe(2);
      expect(groups[0]!.querySelectorAll('.cutie-gap-text').length).toBe(1);
      expect(groups[1]!.querySelectorAll('.cutie-gap-text').length).toBe(2);

      const gaps = container.querySelectorAll('.cutie-gap');
      expect(gaps.length).toBe(3);
    });

    it('orders the banks by their gaps in the content, not by the shuffled choices', () => {
      const container = transformToContainer(`
        <qti-gap-match-interaction response-identifier="R1">
          <qti-gap-text identifier="B1" match-max="1" match-group="GE">Effect A</qti-gap-text>
          <qti-gap-text identifier="A1" match-max="1" match-group="GC">Cause A</qti-gap-text>
          <qti-gap-text identifier="U1" match-max="1" match-group="GX">Fits no gap</qti-gap-text>
          <qti-gap-text identifier="B2" match-max="1" match-group="GE">Effect B</qti-gap-text>
          <p>A <qti-gap identifier="GC"></qti-gap>,
             evidenced by <qti-gap identifier="GE"></qti-gap>.</p>
        </qti-gap-match-interaction>
      `);

      // A choice that fits no gap comes last
      const groups = Array.from(container.querySelectorAll('.cutie-gap-match-choices--group'));
      expect(groups.map((group) => group.getAttribute('data-gaps'))).toEqual(['GC', 'GE', null]);
      expect(Array.from(groups[1]!.querySelectorAll('.cutie-gap-text')).map((el) =>
        el.getAttribute('data-identifier')
      )).toEqual(['B1', 'B2']);
    });

    it('gives unrestricted choices their own bank when a gap accepts only another choice', () => {
      const container = transformToContainer(MIXED_QTI);

      const groups = container.querySelectorAll('.cutie-gap-match-choices--group');
      expect(groups.length).toBe(2);

      const group1Ids = Array.from(groups[0]!.querySelectorAll('.cutie-gap-text')).map((el) =>
        el.getAttribute('data-identifier')
      );
      expect(group1Ids).toEqual(['A1']);

      const group2Ids = Array.from(groups[1]!.querySelectorAll('.cutie-gap-text')).map((el) =>
        el.getAttribute('data-identifier')
      );
      expect(group2Ids).toEqual(['U1', 'U2']);
    });

    it('keeps a single word bank when every choice fits the same gaps', () => {
      const container = transformToContainer(`
        <qti-gap-match-interaction response-identifier="R1">
          <qti-gap-text identifier="A1" match-max="1" match-group="G1">Cause A</qti-gap-text>
          <qti-gap-text identifier="A2" match-max="1" match-group="G1">Cause B</qti-gap-text>
          <p>Fill in <qti-gap identifier="G1"></qti-gap>.</p>
        </qti-gap-match-interaction>
      `);

      expect(container.querySelector('.cutie-gap-match-choices--multi-tray')).toBeNull();
      expect(container.querySelector('.cutie-gap-match-choices--group')).toBeNull();

      const tray = container.querySelector('.cutie-gap-match-choices')!;
      expect(tray.getAttribute('role')).toBe('listbox');
      expect(tray.querySelectorAll('.cutie-gap-text').length).toBe(2);
    });

    it('keeps a single word bank, in choice order, when a choice fits the gaps of two banks', () => {
      const container = transformToContainer(`
        <qti-gap-match-interaction response-identifier="R1">
          <qti-gap-text identifier="B1" match-max="1" match-group="GE">Effect A</qti-gap-text>
          <qti-gap-text identifier="AB" match-max="1" match-group="GC GE">Either</qti-gap-text>
          <qti-gap-text identifier="A1" match-max="1" match-group="GC">Cause A</qti-gap-text>
          <p>A <qti-gap identifier="GC"></qti-gap>,
             evidenced by <qti-gap identifier="GE"></qti-gap>.</p>
        </qti-gap-match-interaction>
      `);

      expect(container.querySelector('.cutie-gap-match-choices--multi-tray')).toBeNull();
      const banks = container.querySelectorAll('[role="listbox"]');
      expect(banks.length).toBe(1);
      expect(Array.from(banks[0]!.querySelectorAll('.cutie-gap-text')).map((el) =>
        el.getAttribute('data-identifier')
      )).toEqual(['B1', 'AB', 'A1']);
      expect(banks[0]!.querySelectorAll('.cutie-gap-text[tabindex="0"]').length).toBe(1);
    });

    it('places a choice whose match-group names two gaps into the second', () => {
      const container = transformToContainer(`
        <qti-gap-match-interaction response-identifier="R1">
          <qti-gap-text identifier="AB" match-max="1" match-group="GC GE">Either</qti-gap-text>
          <qti-gap-text identifier="A1" match-max="1" match-group="GC">Cause A</qti-gap-text>
          <p>A <qti-gap identifier="GC"></qti-gap>,
             evidenced by <qti-gap identifier="GE"></qti-gap>.</p>
        </qti-gap-match-interaction>
      `);
      document.body.appendChild(container);

      try {
        container.querySelector<HTMLElement>('.cutie-gap-text[data-identifier="AB"]')!.click();
        container.querySelector<HTMLElement>('.cutie-gap[data-identifier="GE"]')!.click();

        expect(plainResponses(itemState.collectAll().responses).R1).toEqual(['AB GE']);
      } finally {
        container.remove();
      }
    });

    it('still places a choice from a non-first bank into its gap correctly', () => {
      const container = transformToContainer(DYAD_QTI);
      document.body.appendChild(container);

      try {
        const effectChoice = container.querySelector<HTMLElement>('.cutie-gap-text[data-identifier="B1"]')!;
        const effectGap = container.querySelector<HTMLElement>('.cutie-gap[data-identifier="GE"]')!;

        effectChoice.click();
        effectGap.click();

        expect(effectGap.classList.contains('cutie-gap--filled')).toBe(true);
        expect(effectGap.getAttribute('data-choice-identifier')).toBe('B1');
      } finally {
        container.remove();
      }
    });

    it('returns a picked-up choice when clicking its own bank background', () => {
      const container = transformToContainer(DYAD_QTI);
      document.body.appendChild(container);

      try {
        const causeChoice = container.querySelector<HTMLElement>('.cutie-gap-text[data-identifier="A1"]')!;
        const causeGap = container.querySelector<HTMLElement>('.cutie-gap[data-identifier="GC"]')!;

        causeChoice.click();
        causeGap.click();
        expect(causeGap.classList.contains('cutie-gap--filled')).toBe(true);

        causeGap.click(); // pick back up
        const bank = container.querySelector<HTMLElement>('.cutie-gap-match-choices--group')!;
        bank.click();
        expect(causeGap.classList.contains('cutie-gap--filled')).toBe(false);
      } finally {
        container.remove();
      }
    });

    it('keeps arrow-key navigation within a bank, wrapping instead of crossing into the other bank', () => {
      const container = transformToContainer(DYAD_QTI);
      document.body.appendChild(container);

      try {
        const a1 = container.querySelector<HTMLElement>('.cutie-gap-text[data-identifier="A1"]')!;
        const a2 = container.querySelector<HTMLElement>('.cutie-gap-text[data-identifier="A2"]')!;

        a1.focus();
        a1.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
        expect(document.activeElement).toBe(a2);

        a2.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
        expect(document.activeElement).toBe(a1);
      } finally {
        container.remove();
      }
    });
  });

  describe('word bank labels', () => {
    const LABELS_QTI = `
      <qti-gap-match-interaction response-identifier="R1">
        <qti-gap-text identifier="A1" match-max="1" match-group="GC">Cause A</qti-gap-text>
        <qti-gap-text identifier="B1" match-max="1" match-group="GE">Effect A</qti-gap-text>
        <p>At risk for <qti-gap identifier="GC" data-bank-label="Condition"></qti-gap>,
           evidenced by <qti-gap identifier="GE" data-bank-label="  Evidence  "></qti-gap>.</p>
      </qti-gap-match-interaction>
    `;

    function transformToContainer(qti: string): HTMLElement {
      const doc = createQtiDocument(qti);
      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      return container;
    }

    const labels = (container: HTMLElement) =>
      Array.from(container.querySelectorAll('.cutie-gap-match-bank')).map(
        (section) => section.querySelector('.cutie-gap-match-bank-label')?.textContent ?? null
      );

    it('labels the bank for each gap and names the listbox with the label', () => {
      const container = transformToContainer(LABELS_QTI);

      expect(labels(container)).toEqual(['Condition', 'Evidence']);
      const section = container.querySelector('.cutie-gap-match-bank')!;
      const label = section.querySelector('.cutie-gap-match-bank-label')!;
      const bank = section.querySelector('[role="listbox"]')!;
      expect(bank.getAttribute('aria-labelledby')).toBe(label.id);
      expect(bank.hasAttribute('aria-label')).toBe(false);
      expect(bank.querySelector('.cutie-gap-text')!.getAttribute('data-identifier')).toBe('A1');
    });

    it('renders the label as a label, not a heading', () => {
      const container = transformToContainer(LABELS_QTI);

      expect(container.querySelector('.cutie-gap-match-bank-label')!.tagName).toBe('DIV');
      expect(container.querySelector('h1, h2, h3, h4, h5, h6')).toBeNull();
    });

    it('falls back to an ordinal name for a bank without a label', () => {
      const container = transformToContainer(`
        <qti-gap-match-interaction response-identifier="R1">
          <qti-gap-text identifier="A1" match-max="1" match-group="GC">Cause A</qti-gap-text>
          <qti-gap-text identifier="B1" match-max="1" match-group="GE">Effect A</qti-gap-text>
          <p><qti-gap identifier="GC" data-bank-label="Condition"></qti-gap> <qti-gap identifier="GE" data-bank-label=" "></qti-gap></p>
        </qti-gap-match-interaction>
      `);

      const banks = container.querySelectorAll('.cutie-gap-match-choices--group');
      expect(banks[0]!.hasAttribute('aria-labelledby')).toBe(true);
      expect(banks[1]!.getAttribute('aria-label')).toBe('Word bank 2');
    });

    it('gives a single bank its own label', () => {
      const container = transformToContainer(`
        <qti-gap-match-interaction response-identifier="R1">
          <qti-gap-text identifier="A1" match-max="1">Cause A</qti-gap-text>
          <qti-gap-text identifier="A2" match-max="1">Cause B</qti-gap-text>
          <p>Fill in <qti-gap identifier="G1" data-bank-label="Condition"></qti-gap>.</p>
        </qti-gap-match-interaction>
      `);

      expect(labels(container)).toEqual(['Condition']);
      expect(container.querySelector('.cutie-gap-match-bank')!.querySelectorAll('.cutie-gap-text').length).toBe(2);
    });

    it('labels a bank that spans two gaps by the first of them with a label', () => {
      const container = transformToContainer(`
        <qti-gap-match-interaction response-identifier="R1">
          <qti-gap-text identifier="A1" match-max="1" match-group="GC">Cause A</qti-gap-text>
          <qti-gap-text identifier="B1" match-max="1" match-group="GE1 GE2">Effect A</qti-gap-text>
          <qti-gap-text identifier="B2" match-max="1" match-group="GE1 GE2">Effect B</qti-gap-text>
          <p><qti-gap identifier="GC"></qti-gap> <qti-gap identifier="GE1"></qti-gap>
             <qti-gap identifier="GE2" data-bank-label="Evidence"></qti-gap></p>
        </qti-gap-match-interaction>
      `);

      expect(labels(container)).toEqual([null, 'Evidence']);
    });

    it('drops the labels when a choice that fits two banks keeps the single bank', () => {
      const container = transformToContainer(`
        <qti-gap-match-interaction response-identifier="R1">
          <qti-gap-text identifier="AB" match-max="1" match-group="GC GE">Either</qti-gap-text>
          <qti-gap-text identifier="B1" match-max="1" match-group="GE">Effect A</qti-gap-text>
          <p><qti-gap identifier="GC" data-bank-label="Condition"></qti-gap> <qti-gap identifier="GE" data-bank-label="Evidence"></qti-gap></p>
        </qti-gap-match-interaction>
      `);

      expect(container.querySelector('.cutie-gap-match-bank-label')).toBeNull();
      expect(container.querySelector('.cutie-gap-match-bank')).toBeNull();
      expect(container.querySelector('[role="listbox"]')!.getAttribute('aria-label')).toBe('Available choices');
    });

    it('keeps a heading in the content as ordinary content', () => {
      const container = transformToContainer(`
        <qti-gap-match-interaction response-identifier="R1">
          <qti-gap-text identifier="A1" match-max="1">Choice A</qti-gap-text>
          <h3>Instructions</h3>
          <p>Fill in <qti-gap identifier="G1"></qti-gap>.</p>
        </qti-gap-match-interaction>
      `);

      expect(container.querySelector('.cutie-gap-match-content h3')!.textContent).toBe('Instructions');
    });
  });

  describe('response serialization', () => {
    // Multiple gaps across two word banks. This is the contract between the
    // client and the server scorer — the value collected for each filled gap
    // must be a "choiceId gapId" directedPair string.
    const MULTI_GAP_QTI = `
      <qti-gap-match-interaction response-identifier="R1" max-associations="0">
        <qti-gap-text identifier="ACT1" match-max="1" match-group="GA1 GA2">Action 1</qti-gap-text>
        <qti-gap-text identifier="ACT2" match-max="1" match-group="GA1 GA2">Action 2</qti-gap-text>
        <qti-gap-text identifier="PAR1" match-max="1" match-group="GP1">Parameter 1</qti-gap-text>
        <div class="qti-layout-row">
          <div class="qti-layout-col6"><p>Actions<qti-gap identifier="GA1"></qti-gap><qti-gap identifier="GA2"></qti-gap></p></div>
          <div class="qti-layout-col6"><p>Parameters<qti-gap identifier="GP1"></qti-gap></p></div>
        </div>
      </qti-gap-match-interaction>
    `;

    function transformToContainer(qti: string, cardinality?: string): HTMLElement {
      const doc = createQtiDocument(qti, cardinality);
      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      return container;
    }

    function place(container: HTMLElement, choiceId: string, gapId: string): void {
      container.querySelector<HTMLElement>(`.cutie-gap-text[data-identifier="${choiceId}"]`)!.click();
      container.querySelector<HTMLElement>(`.cutie-gap[data-identifier="${gapId}"]`)!.click();
    }

    it.each(['single', 'multiple'])('collects null when no gaps are filled, for a %s response', (cardinality) => {
      const container = transformToContainer(MULTI_GAP_QTI, cardinality);
      document.body.appendChild(container);

      try {
        expect(plainResponses(itemState.collectAll().responses).R1).toBeNull();
      } finally {
        container.remove();
      }
    });

    it('collects the one pair as a string for a single response', () => {
      const container = transformToContainer(MULTI_GAP_QTI.replace('max-associations="0"', 'max-associations="1"'), 'single');
      document.body.appendChild(container);

      try {
        place(container, 'ACT1', 'GA1');
        expect(plainResponses(itemState.collectAll().responses).R1).toBe('ACT1 GA1');
      } finally {
        container.remove();
      }
    });

    it('serializes each filled gap as a "choiceId gapId" directedPair', () => {
      const container = transformToContainer(MULTI_GAP_QTI);
      document.body.appendChild(container);

      try {
        place(container, 'ACT1', 'GA1');
        place(container, 'ACT2', 'GA2');
        place(container, 'PAR1', 'GP1');

        // Order follows placement order; scoring treats it as an unordered set.
        expect(plainResponses(itemState.collectAll().responses).R1).toEqual(['ACT1 GA1', 'ACT2 GA2', 'PAR1 GP1']);
      } finally {
        container.remove();
      }
    });

    it('drops a pair from the serialized response when its gap is cleared', () => {
      const container = transformToContainer(MULTI_GAP_QTI);
      document.body.appendChild(container);

      try {
        place(container, 'ACT1', 'GA1');
        place(container, 'PAR1', 'GP1');
        expect(plainResponses(itemState.collectAll().responses).R1).toEqual(['ACT1 GA1', 'PAR1 GP1']);

        // Pick the choice back up and return it to its bank.
        const gap = container.querySelector<HTMLElement>('.cutie-gap[data-identifier="GA1"]')!;
        gap.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));

        expect(plainResponses(itemState.collectAll().responses).R1).toEqual(['PAR1 GP1']);
      } finally {
        container.remove();
      }
    });

    it('reflects a moved choice under its new gap', () => {
      const container = transformToContainer(MULTI_GAP_QTI);
      document.body.appendChild(container);

      try {
        place(container, 'ACT1', 'GA1');
        expect(plainResponses(itemState.collectAll().responses).R1).toEqual(['ACT1 GA1']);

        // Pick up from GA1 and drop into GA2 (same match-group).
        container.querySelector<HTMLElement>('.cutie-gap[data-identifier="GA1"]')!.click();
        container.querySelector<HTMLElement>('.cutie-gap[data-identifier="GA2"]')!.click();

        expect(plainResponses(itemState.collectAll().responses).R1).toEqual(['ACT1 GA2']);
      } finally {
        container.remove();
      }
    });

    // max-associations defaults to 1 (QTI 3 GapMatchInteraction); a value
    // that isn't a non-negative integer is read as the default
    for (const [label, attribute] of [['without max-associations', ''], ['when max-associations is "abc"', 'max-associations="abc"']]) {
      it(`refuses a second pair ${label}`, () => {
        const container = transformToContainer(MULTI_GAP_QTI.replace('max-associations="0"', attribute));
        document.body.appendChild(container);

        try {
          place(container, 'ACT1', 'GA1');
          place(container, 'PAR1', 'GP1');
          expect(plainResponses(itemState.collectAll().responses).R1).toEqual(['ACT1 GA1']);
        } finally {
          container.remove();
        }
      });
    }
  });
});

describe('gapMatchInteraction evaluation', () => {
  let itemState: ItemStateImpl;

  beforeEach(() => {
    itemState = new ItemStateImpl();
  });

  function render(interactionAttrs: string, declaration: string): HTMLElement {
    const doc = createQtiDocument(`
      <qti-response-declaration identifier="R1" cardinality="multiple" base-type="directedPair">
        ${declaration}
      </qti-response-declaration>
      ${BASIC_GAP_MATCH_QTI.replace('response-identifier="R1"', `response-identifier="R1" ${interactionAttrs}`)}
    `);
    const container = document.createElement('div');
    container.appendChild(transformInteraction(doc, itemState));
    return container;
  }

  it('renders nothing when there is no correct response', () => {
    const container = render('', '<qti-default-value><qti-value>C1 G1</qti-value></qti-default-value>');
    expect(container.querySelector('.cutie-inline-answer-mark')).toBeNull();
  });

  it('restores a response without announcing its placements', () => {
    vi.mocked(announce).mockClear();
    const container = render('', '<qti-default-value><qti-value>C1 G1</qti-value></qti-default-value>');
    expect(container.querySelector('[data-identifier="G1"]')!.textContent).not.toBe('');
    expect(announce).not.toHaveBeenCalled();
  });

  /** The mark after a gap, past the comma read but not drawn */
  /** The gap's mark: in one box with the gap, after it and the comma read before it (see combineInText) */
  const markAfter = (gap: Element) => {
    expect(gap.parentElement!.classList.contains('cutie-answer-combined')).toBe(true);
    expect(gap.nextElementSibling!.classList.contains('cutie-answer-lead')).toBe(true);
    const key = gap.nextElementSibling!.nextElementSibling!;
    expect(key.classList.contains('cutie-answer-combined__key')).toBe(true);
    return key.firstElementChild as HTMLElement;
  };
  const textOf = (mark: Element) => mark.textContent!.replace('\u2060', '');
  /** The grade leading a gap's box, before the gap (see combineInText) */
  const gradeBefore = (gap: Element) => gap.parentElement!.querySelector(':scope > .cutie-answer-grade');

  it('gives the correct choice in one box with each gap whose placement differs, read in order', () => {
    const container = render(
      '',
      `<qti-default-value><qti-value>C1 G1</qti-value></qti-default-value>
       <qti-correct-response><qti-value>C2 G1</qti-value><qti-value>C1 G2</qti-value></qti-correct-response>`,
    );
    const gaps = Array.from(container.querySelectorAll<HTMLElement>('.cutie-gap'));
    expect(gaps).toHaveLength(2);
    for (const [gap, label] of [[gaps[0]!, 'Choice 2'], [gaps[1]!, 'Choice 1']] as const) {
      const mark = markAfter(gap);
      expect(mark.querySelector('.cutie-answer-value--box')!.textContent).toBe(label);
      // The gaps are focusable: each is described by its own mark
      expect(gap.getAttribute('aria-describedby')).toContain(mark.id);
      expect(textOf(mark)).toBe(`Correct answer: ${label}.`);
      expect(mark.hasAttribute('aria-hidden')).toBe(false);
    }
    // The learner's placement is untouched
    expect(gaps[0]!.getAttribute('data-choice-identifier')).toBe('C1');
    expect(gaps[0]!.querySelector('.cutie-gap-content')!.textContent).toBe('Choice 1.');
  });

  it('judges nothing without core\'s stamp, even a placement in the correct response', () => {
    const doc = createQtiDocument(`
      <qti-response-declaration identifier="R1" cardinality="multiple" base-type="directedPair">
        <qti-default-value><qti-value>C2 G1</qti-value></qti-default-value>
        <qti-correct-response><qti-value>C2 G1</qti-value><qti-value>C1 G2</qti-value></qti-correct-response>
      </qti-response-declaration>
      ${BASIC_GAP_MATCH_QTI}
    `);
    const container = document.createElement('div');
    container.appendChild(transformInteraction(doc, itemState));
    const gap = container.querySelector<HTMLElement>('.cutie-gap[data-identifier="G1"]')!;
    expect(gradeBefore(gap)).toBeNull();
    expect(textOf(markAfter(gap))).toBe('Correct answer: Choice 2.');
    expect(gap.dataset.cutieAnswer).toBe('yours');
  });

  it('leads a gap\'s box with the icon of a placement core grades correct, though the correct response lacks it', () => {
    const doc = createQtiDocument(`
      <qti-response-declaration identifier="R1" cardinality="multiple" base-type="directedPair">
        <qti-default-value><qti-value>C1 G1</qti-value></qti-default-value>
        <qti-correct-response><qti-value>C2 G1</qti-value></qti-correct-response>
      </qti-response-declaration>
      ${BASIC_GAP_MATCH_QTI.replace('<qti-gap identifier="G1"', '<qti-gap data-cutie-key-match="" identifier="G1"')}
    `);
    const container = document.createElement('div');
    container.appendChild(transformInteraction(doc, itemState));
    const gap = container.querySelector<HTMLElement>('.cutie-gap[data-identifier="G1"]')!;
    const grade = gradeBefore(gap)!;
    expect(grade.classList.contains('cutie-answer-grade--correct')).toBe(true);
    expect(grade.nextSibling!.textContent).toBe(' ');
    expect(grade.nextElementSibling).toBe(gap);
    // No key value, so no divider
    expect(gap.nextElementSibling).toBeNull();
    expect(gap.dataset.cutieAnswer).toBe('yours-correct');
    expect(gap.getAttribute('aria-describedby')).toContain(grade.id);
  });

  it('leads a gap\'s box with the icon of a placement core grades incorrect, then gives the key\'s choice', () => {
    const doc = createQtiDocument(`
      <qti-response-declaration identifier="R1" cardinality="multiple" base-type="directedPair">
        <qti-default-value><qti-value>C1 G1</qti-value></qti-default-value>
        <qti-correct-response><qti-value>C2 G1</qti-value></qti-correct-response>
      </qti-response-declaration>
      ${BASIC_GAP_MATCH_QTI.replace('<qti-gap identifier="G1"', '<qti-gap data-cutie-key-mismatch="" identifier="G1"')}
    `);
    const container = document.createElement('div');
    container.appendChild(transformInteraction(doc, itemState));
    const gap = container.querySelector<HTMLElement>('.cutie-gap[data-identifier="G1"]')!;
    expect(gradeBefore(gap)!.classList.contains('cutie-answer-grade--incorrect')).toBe(true);
    expect(textOf(markAfter(gap))).toBe('Correct answer: Choice 2.');
    expect(gap.dataset.cutieAnswer).toBe('yours-incorrect');
  });

  it('shows the choice core picked for a gap over the one the correct response gives it', () => {
    // C2 is accepted in G1, so core picks C1 for G2, where the correct response gives C2
    const doc = createQtiDocument(`
      <qti-response-declaration identifier="R1" cardinality="multiple" base-type="directedPair">
        <qti-default-value><qti-value>C2 G1</qti-value></qti-default-value>
        <qti-correct-response><qti-value>C1 G1</qti-value><qti-value>C2 G2</qti-value></qti-correct-response>
      </qti-response-declaration>
      ${BASIC_GAP_MATCH_QTI
    .replace('<qti-gap identifier="G1"', '<qti-gap data-cutie-key-match="" identifier="G1"')
    .replace('<qti-gap identifier="G2"', '<qti-gap data-cutie-key-answer="C1" identifier="G2"')}
    `);
    const container = document.createElement('div');
    container.appendChild(transformInteraction(doc, itemState));
    const gap = container.querySelector<HTMLElement>('.cutie-gap[data-identifier="G2"]')!;
    expect(textOf(markAfter(gap))).toBe('Correct answer: Choice 1.');
  });

  it('is described by what it holds, and how to move it only while answering', () => {
    const container = render('', '<qti-default-value><qti-value>C1 G1</qti-value></qti-default-value>');
    const gap = container.querySelector<HTMLElement>('.cutie-gap[data-identifier="G1"]')!;
    const description = () => (gap.getAttribute('aria-describedby') ?? '').split(/\s+/)
      .map((id) => container.querySelector(`[id="${id}"]`)!.textContent);
    // Named by its sentence (see contextLabels), never by what it holds
    expect(gap.hasAttribute('aria-label')).toBe(false);
    expect(description()).toEqual(['Choice 1.', 'Press Enter to pick up, or Backspace to remove.']);
    itemState.setInteractionState('readonly');
    expect(description()).toEqual(['Choice 1.']);
    // Nor while a submission is pending
    itemState.setInteractionState('disabled');
    expect(description()).toEqual(['Choice 1.']);
    itemState.setInteractionState('enabled');
    expect(description()).toEqual(['Choice 1.', 'Press Enter to pick up, or Backspace to remove.']);
    // An empty gap is described by nothing it holds
    const empty = container.querySelector<HTMLElement>('.cutie-gap[data-identifier="G2"]')!;
    expect(container.querySelector(`[id="${empty.getAttribute('aria-describedby')}"]`)!.textContent).toBe('');
  });

  it('keeps the gaps focusable and the bank aria-disabled while read only', () => {
    const container = render('', '<qti-default-value><qti-value>C1 G1</qti-value></qti-default-value>');
    itemState.setInteractionState('readonly');
    const gaps = Array.from(container.querySelectorAll<HTMLElement>('.cutie-gap'));
    expect(gaps.every((gap) => gap.getAttribute('tabindex') === '0' && gap.getAttribute('aria-disabled') === 'true')).toBe(true);
    expect(Array.from(container.querySelectorAll('.cutie-gap-text')).every((token) => token.getAttribute('aria-disabled') === 'true')).toBe(true);
    expect(container.querySelector('.cutie-gap-match-interaction--readonly')).not.toBeNull();
  });
});

describe('gapMatchInteraction gap sizing', () => {
  const GROUPED_QTI = `
    <qti-gap-match-interaction response-identifier="R1">
      <qti-gap-text identifier="S1" match-group="GS">at</qti-gap-text>
      <qti-gap-text identifier="S2" match-group="GS">atom</qti-gap-text>
      <qti-gap-text identifier="L1" match-group="GL">wavelength</qti-gap-text>
      <p><qti-gap identifier="GS"></qti-gap> <qti-gap identifier="GL"></qti-gap></p>
    </qti-gap-match-interaction>
  `;

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sizes each gap, once mounted, to the widest choice it accepts', () => {
    // jsdom has no layout: 16px font, 8px per character of measured text
    vi.spyOn(window, 'getComputedStyle').mockReturnValue({ fontSize: '16px' } as CSSStyleDeclaration);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return { width: (this.textContent?.length ?? 0) * 8 } as DOMRect;
    });

    const mountCallbacks: Array<() => void> = [];
    const doc = createQtiDocument(GROUPED_QTI);
    const container = document.createElement('div');
    container.appendChild(transformInteraction(doc, new ItemStateImpl(), {
      onMount: (callback) => mountCallbacks.push(callback),
    }));
    const gap = (id: string) => container.querySelector<HTMLElement>(`.cutie-gap[data-identifier="${id}"]`)!;

    expect(gap('GS').style.getPropertyValue('--cutie-gap-fill-width')).toBe('');
    mountCallbacks.forEach((callback) => callback());

    // "atom" (32px) is the widest choice GS accepts; GL accepts only "wavelength" (80px)
    expect(gap('GS').style.getPropertyValue('--cutie-gap-fill-width')).toBe('2em');
    expect(gap('GL').style.getPropertyValue('--cutie-gap-fill-width')).toBe('5em');
    // The measuring probe is removed
    expect(container.querySelectorAll('.cutie-gap-content')).toHaveLength(2);
  });

  it('adds padding and border when gaps are border-box', () => {
    vi.spyOn(window, 'getComputedStyle').mockReturnValue({
      fontSize: '16px',
      boxSizing: 'border-box',
      paddingLeft: '8px',
      paddingRight: '8px',
      borderLeftWidth: '2px',
      borderRightWidth: '2px',
    } as CSSStyleDeclaration);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return { width: (this.textContent?.length ?? 0) * 8 } as DOMRect;
    });

    const mountCallbacks: Array<() => void> = [];
    const container = document.createElement('div');
    container.appendChild(transformInteraction(createQtiDocument(GROUPED_QTI), new ItemStateImpl(), {
      onMount: (callback) => mountCallbacks.push(callback),
    }));
    mountCallbacks.forEach((callback) => callback());

    // 32px of text + 20px of padding and border
    const gap = container.querySelector<HTMLElement>('.cutie-gap[data-identifier="GS"]')!;
    expect(gap.style.getPropertyValue('--cutie-gap-fill-width')).toBe('3.25em');
  });
});
