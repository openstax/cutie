import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ItemStateImpl } from '../../../state/itemState.js';
import { announce } from '../../../utils/liveRegion.js';
import { registry } from '../../registry.js';
import type { TransformContext } from '../../types.js';

vi.mock('../../../utils/liveRegion.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../../utils/liveRegion.js')>();
  return { ...original, announce: vi.fn(original.announce) };
});

// Side-effect import to register the handlers (includes gap handler)
import './index.js';

function createQtiDocument(interactionHtml: string): Document {
  const html = `
    <html>
      <body>
        <qti-item-body>${interactionHtml}</qti-item-body>
      </body>
    </html>
  `;
  const parser = new DOMParser();
  return parser.parseFromString(html, 'text/html');
}

function transformInteraction(
  doc: Document,
  itemState: ItemStateImpl,
  contextOverrides?: Partial<TransformContext>
): DocumentFragment {
  const interaction = doc.querySelector('qti-gap-match-interaction')!;

  const context: TransformContext = {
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
  <qti-gap-match-interaction response-identifier="R1">
    <qti-gap-text identifier="C1" match-max="1">Choice 1</qti-gap-text>
    <qti-gap-text identifier="C2" match-max="1">Choice 2</qti-gap-text>
    <p>Fill in the <qti-gap identifier="G1"></qti-gap> and <qti-gap identifier="G2"></qti-gap></p>
  </qti-gap-match-interaction>
`;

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
        <qti-gap-match-interaction response-identifier="R1" min-associations="2">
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
  });

  describe('keyboard and screen reader access', () => {
    // BASIC_GAP_MATCH_QTI: choices C1, C2; gaps G1, G2
    let container: HTMLElement;

    beforeEach(() => {
      container = document.createElement('div');
      container.appendChild(transformInteraction(createQtiDocument(BASIC_GAP_MATCH_QTI), itemState));
      document.body.appendChild(container);
    });

    afterEach(() => {
      container.remove();
    });

    const choice = (id: string) => container.querySelector<HTMLElement>(`.cutie-gap-text[data-identifier="${id}"]`)!;
    const gap = (id: string) => container.querySelector<HTMLElement>(`.cutie-gap[data-identifier="${id}"]`)!;
    const press = (element: HTMLElement, key: string) =>
      element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));

    it('keeps a filled gap as a Tab stop when nothing is selected', () => {
      choice('C1').click();
      gap('G1').click();

      expect(gap('G1').getAttribute('tabindex')).toBe('0');
      expect(gap('G1').getAttribute('aria-disabled')).toBe('false');
      expect(gap('G2').getAttribute('tabindex')).toBe('-1');
      expect(gap('G2').getAttribute('aria-disabled')).toBe('true');
    });

    it('keeps the gap a choice came from as a Tab stop while it is held', () => {
      choice('C1').click();
      gap('G1').click();
      press(gap('G1'), 'Enter');

      expect(gap('G1').classList.contains('cutie-gap--selected')).toBe(true);
      expect(gap('G1').getAttribute('tabindex')).toBe('0');
      expect(gap('G2').getAttribute('tabindex')).toBe('0');
    });

    it('names a gap by what it holds, with how to change it', () => {
      expect(gap('G1').getAttribute('aria-label')).toBe('empty');

      choice('C1').click();
      gap('G1').click();

      expect(gap('G1').getAttribute('aria-label')).toBe(
        'contains Choice 1. Press Enter to pick up, or Backspace to remove.'
      );
    });

    it('returns a choice with Backspace and focuses it in its bank', () => {
      choice('C1').click();
      gap('G1').click();
      gap('G1').focus();
      press(gap('G1'), 'Backspace');

      expect(gap('G1').classList.contains('cutie-gap--filled')).toBe(false);
      expect(gap('G1').getAttribute('tabindex')).toBe('-1');
      expect(document.activeElement).toBe(choice('C1'));
      expect(choice('C1').getAttribute('tabindex')).toBe('0');
      expect(choice('C2').getAttribute('tabindex')).toBe('-1');
    });

    it('clears a held choice when Delete returns it from the gap it came from', () => {
      choice('C1').click();
      gap('G1').click();
      press(gap('G1'), 'Enter');
      press(gap('G1'), 'Delete');

      expect(gap('G1').classList.contains('cutie-gap--selected')).toBe(false);
      expect(gap('G2').getAttribute('tabindex')).toBe('-1');
    });

    it('returns focus to the bank choice where the selection began on Escape', () => {
      choice('C1').click();
      gap('G1').focus();
      press(gap('G1'), 'Escape');

      expect(document.activeElement).toBe(choice('C1'));
      expect(choice('C1').getAttribute('aria-selected')).toBe('false');
    });

    it('returns focus to the gap where the selection began on Escape', () => {
      choice('C1').click();
      gap('G1').click();
      press(gap('G1'), 'Enter');
      gap('G2').focus();
      press(gap('G2'), 'Escape');

      expect(document.activeElement).toBe(gap('G1'));
      expect(gap('G1').classList.contains('cutie-gap--filled')).toBe(true);
    });

    it('leaves focus on a gap that stays a Tab stop after Escape', () => {
      choice('C1').click();
      gap('G1').click();
      choice('C2').click();
      gap('G1').focus();
      press(gap('G1'), 'Escape');

      expect(document.activeElement).toBe(gap('G1'));
    });

    it('keeps a focused gap focusable when it stops being a Tab stop', () => {
      // Selecting C1 makes the empty G1 a target; ending the attempt takes
      // away its Tab stop while it has focus
      choice('C1').click();
      gap('G1').focus();
      itemState.setInteractionState('disabled');

      expect(gap('G1').getAttribute('tabindex')).toBe('-1');
      expect(document.activeElement).toBe(gap('G1'));
    });

    it('does not double the period after a choice that ends a sentence', () => {
      const own = document.createElement('div');
      own.appendChild(transformInteraction(createQtiDocument(`
        <qti-gap-match-interaction response-identifier="R2">
          <qti-gap-text identifier="P1" match-max="1">Water.</qti-gap-text>
          <p>Fill in <qti-gap identifier="PG"></qti-gap></p>
        </qti-gap-match-interaction>
      `), itemState));
      document.body.appendChild(own);
      try {
        own.querySelector<HTMLElement>('.cutie-gap-text')!.click();
        own.querySelector<HTMLElement>('.cutie-gap')!.click();

        expect(own.querySelector('.cutie-gap')!.getAttribute('aria-label')).toBe(
          'contains Water. Press Enter to pick up, or Backspace to remove.'
        );
      } finally {
        own.remove();
      }
    });

    it('marks the selected choice with aria-selected, not aria-pressed', () => {
      expect(choice('C1').getAttribute('aria-selected')).toBe('false');

      choice('C1').click();
      expect(choice('C1').getAttribute('aria-selected')).toBe('true');
      expect(choice('C1').hasAttribute('aria-pressed')).toBe(false);

      choice('C1').click();
      expect(choice('C1').getAttribute('aria-selected')).toBe('false');
    });

    it('keeps filled gaps focusable but disabled, without the keyboard hint, after the attempt ends', () => {
      choice('C1').click();
      gap('G1').click();
      itemState.setInteractionState('disabled');

      expect(gap('G1').getAttribute('tabindex')).toBe('0');
      expect(gap('G1').getAttribute('aria-disabled')).toBe('true');
      expect(gap('G1').getAttribute('aria-label')).toBe('contains Choice 1.');
      expect(gap('G2').getAttribute('tabindex')).toBe('-1');

      itemState.setInteractionState('enabled');
      expect(gap('G1').getAttribute('aria-disabled')).toBe('false');
      expect(gap('G1').getAttribute('aria-label')).toContain('Press Enter to pick up');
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

  describe('match groups and layout', () => {
    // Content laid out with the QTI layout grid, with gaps restricted to
    // choices from their own match-group.
    const LAYOUT_COLUMNS_QTI = `
      <qti-gap-match-interaction response-identifier="R1">
        <qti-gap-text identifier="ACT1" match-max="1" match-group="actions">Action 1</qti-gap-text>
        <qti-gap-text identifier="ACT2" match-max="1" match-group="actions">Action 2</qti-gap-text>
        <qti-gap-text identifier="PAR1" match-max="1" match-group="parameters">Parameter 1</qti-gap-text>
        <div class="qti-layout-row">
          <div class="qti-layout-col6"><p>Actions<qti-gap identifier="GA1" match-group="actions"></qti-gap></p></div>
          <div class="qti-layout-col6"><p>Parameters<qti-gap identifier="GP1" match-group="parameters"></qti-gap></p></div>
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

    it('renders one word bank per match-group, each with one tabbable choice', () => {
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

    it('preserves each gap match-group so drops stay group-restricted', () => {
      const container = transformToContainer(LAYOUT_COLUMNS_QTI);

      const groups = Array.from(container.querySelectorAll('.cutie-gap')).map((g) =>
        g.getAttribute('data-match-group')
      );
      expect(groups).toEqual(['actions', 'parameters']);
    });

    it('exposes only same-group gaps to the tab order when a choice is selected', () => {
      const container = transformToContainer(LAYOUT_COLUMNS_QTI);
      document.body.appendChild(container);

      try {
        const actionChoice = container.querySelector<HTMLElement>('.cutie-gap-text[data-identifier="ACT1"]')!;
        const actionGap = container.querySelector<HTMLElement>('.cutie-gap[data-identifier="GA1"]')!;
        const parameterGap = container.querySelector<HTMLElement>('.cutie-gap[data-identifier="GP1"]')!;

        // Before selection, no gap is filled, so none is in the tab order.
        expect(actionGap.getAttribute('tabindex')).toBe('-1');
        expect(parameterGap.getAttribute('tabindex')).toBe('-1');

        actionChoice.click();

        // Only the gap sharing the choice's match-group becomes focusable.
        expect(actionGap.getAttribute('tabindex')).toBe('0');
        expect(parameterGap.getAttribute('tabindex')).toBe('-1');
      } finally {
        container.remove();
      }
    });

    it('takes empty gaps out of the tab order when the selection is cleared', () => {
      const container = transformToContainer(LAYOUT_COLUMNS_QTI);
      document.body.appendChild(container);

      try {
        const actionChoice = container.querySelector<HTMLElement>('.cutie-gap-text[data-identifier="ACT1"]')!;
        const actionGap = container.querySelector<HTMLElement>('.cutie-gap[data-identifier="GA1"]')!;

        actionChoice.click();
        expect(actionGap.getAttribute('tabindex')).toBe('0');

        // Toggling the same choice off clears the selection.
        actionChoice.click();
        expect(actionGap.getAttribute('tabindex')).toBe('-1');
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

  describe('per-group word banks (flowing sentence, no layout columns)', () => {
    // Two match-groups, one gap each, both gaps in ONE flowing sentence — no
    // qti-layout-col at all. Shaped like the gap-match rationale "dyad".
    const DYAD_QTI = `
      <qti-gap-match-interaction response-identifier="R1">
        <qti-gap-text identifier="A1" match-max="1" match-group="cause">Cause A</qti-gap-text>
        <qti-gap-text identifier="A2" match-max="1" match-group="cause">Cause B</qti-gap-text>
        <qti-gap-text identifier="B1" match-max="1" match-group="effect">Effect A</qti-gap-text>
        <qti-gap-text identifier="B2" match-max="1" match-group="effect">Effect B</qti-gap-text>
        <p>The station data indicate a <qti-gap identifier="GC" match-group="cause"></qti-gap>,
           evidenced by <qti-gap identifier="GE" match-group="effect"></qti-gap>.</p>
      </qti-gap-match-interaction>
    `;

    // One match-group spanning two gaps, still one flowing sentence. Shaped
    // like the gap-match rationale "triad".
    const TRIAD_QTI = `
      <qti-gap-match-interaction response-identifier="R1">
        <qti-gap-text identifier="A1" match-max="1" match-group="cause">Cause A</qti-gap-text>
        <qti-gap-text identifier="B1" match-max="1" match-group="effects">Effect A</qti-gap-text>
        <qti-gap-text identifier="B2" match-max="1" match-group="effects">Effect B</qti-gap-text>
        <p>The station data indicate a <qti-gap identifier="GC" match-group="cause"></qti-gap>,
           evidenced by <qti-gap identifier="GE1" match-group="effects"></qti-gap> and
           <qti-gap identifier="GE2" match-group="effects"></qti-gap>.</p>
      </qti-gap-match-interaction>
    `;

    // Grouped and ungrouped choices mixed, no columns — the ungrouped
    // choices should still form their own bucket.
    const MIXED_QTI = `
      <qti-gap-match-interaction response-identifier="R1">
        <qti-gap-text identifier="A1" match-max="1" match-group="a">Grouped A</qti-gap-text>
        <qti-gap-text identifier="U1" match-max="1">Ungrouped A</qti-gap-text>
        <qti-gap-text identifier="U2" match-max="1">Ungrouped B</qti-gap-text>
        <p>Fill in <qti-gap identifier="G1" match-group="a"></qti-gap> and <qti-gap identifier="G2"></qti-gap>.</p>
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

    it('splits choices into per-group banks for a dyad-shaped sentence', () => {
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

    it('splits choices into per-group banks for a triad-shaped sentence (one group spanning two gaps)', () => {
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
          <qti-gap-text identifier="B1" match-max="1" match-group="effect">Effect A</qti-gap-text>
          <qti-gap-text identifier="A1" match-max="1" match-group="cause">Cause A</qti-gap-text>
          <qti-gap-text identifier="U1" match-max="1" match-group="unused">Unused</qti-gap-text>
          <qti-gap-text identifier="B2" match-max="1" match-group="effect">Effect B</qti-gap-text>
          <p>A <qti-gap identifier="GC" match-group="cause"></qti-gap>,
             evidenced by <qti-gap identifier="GE" match-group="effect"></qti-gap>.</p>
        </qti-gap-match-interaction>
      `);

      const groups = Array.from(container.querySelectorAll('.cutie-gap-match-choices--group'));
      expect(groups.map((group) => group.getAttribute('data-match-group'))).toEqual(['cause', 'effect', 'unused']);
      expect(Array.from(groups[1]!.querySelectorAll('.cutie-gap-text')).map((el) =>
        el.getAttribute('data-identifier')
      )).toEqual(['B1', 'B2']);
    });

    it('treats ungrouped choices as their own bucket when mixed with a grouped choice', () => {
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

    it('keeps a single word bank when every choice shares one match-group', () => {
      const container = transformToContainer(`
        <qti-gap-match-interaction response-identifier="R1">
          <qti-gap-text identifier="A1" match-max="1" match-group="cause">Cause A</qti-gap-text>
          <qti-gap-text identifier="A2" match-max="1" match-group="cause">Cause B</qti-gap-text>
          <p>Fill in <qti-gap identifier="G1" match-group="cause"></qti-gap>.</p>
        </qti-gap-match-interaction>
      `);

      expect(container.querySelector('.cutie-gap-match-choices--multi-tray')).toBeNull();
      expect(container.querySelector('.cutie-gap-match-choices--group')).toBeNull();

      const tray = container.querySelector('.cutie-gap-match-choices')!;
      expect(tray.getAttribute('role')).toBe('listbox');
      expect(tray.querySelectorAll('.cutie-gap-text').length).toBe(2);
    });

    it('keeps a single word bank, in choice order, when a choice is in several match-groups', () => {
      const container = transformToContainer(`
        <qti-gap-match-interaction response-identifier="R1">
          <qti-gap-text identifier="B1" match-max="1" match-group="effect">Effect A</qti-gap-text>
          <qti-gap-text identifier="AB" match-max="1" match-group="cause effect">Either</qti-gap-text>
          <qti-gap-text identifier="A1" match-max="1" match-group="cause">Cause A</qti-gap-text>
          <p>A <qti-gap identifier="GC" match-group="cause"></qti-gap>,
             evidenced by <qti-gap identifier="GE" match-group="effect"></qti-gap>.</p>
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

    it('places a choice in several match-groups into a gap of its second group', () => {
      const container = transformToContainer(`
        <qti-gap-match-interaction response-identifier="R1">
          <qti-gap-text identifier="AB" match-max="1" match-group="cause effect">Either</qti-gap-text>
          <qti-gap-text identifier="A1" match-max="1" match-group="cause">Cause A</qti-gap-text>
          <p>A <qti-gap identifier="GC" match-group="cause"></qti-gap>,
             evidenced by <qti-gap identifier="GE" match-group="effect"></qti-gap>.</p>
        </qti-gap-match-interaction>
      `);
      document.body.appendChild(container);

      try {
        container.querySelector<HTMLElement>('.cutie-gap-text[data-identifier="AB"]')!.click();
        container.querySelector<HTMLElement>('.cutie-gap[data-identifier="GE"]')!.click();

        expect(itemState.collectAll().responses.R1).toEqual(['AB GE']);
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

  describe('word bank headings', () => {
    const HEADINGS_QTI = `
      <qti-gap-match-interaction response-identifier="R1">
        <qti-gap-text identifier="A1" match-max="1" match-group="cause">Cause A</qti-gap-text>
        <qti-gap-text identifier="B1" match-max="1" match-group="effect">Effect A</qti-gap-text>
        <h3 data-for-match-group="cause">Condition</h3>
        <h4 data-for-match-group="effect">Evidence <em>found</em></h4>
        <p>At risk for <qti-gap identifier="GC" match-group="cause"></qti-gap>,
           evidenced by <qti-gap identifier="GE" match-group="effect"></qti-gap>.</p>
      </qti-gap-match-interaction>
    `;

    function transformToContainer(qti: string): HTMLElement {
      const doc = createQtiDocument(qti);
      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      return container;
    }

    it('moves each heading into its group bank and names the listbox with it', () => {
      const container = transformToContainer(HEADINGS_QTI);

      const sections = container.querySelectorAll('.cutie-gap-match-bank');
      expect(sections.length).toBe(2);

      const heading = sections[0]!.querySelector('h3.cutie-gap-match-bank-heading')!;
      expect(heading.textContent).toBe('Condition');
      const bank = sections[0]!.querySelector('[role="listbox"]')!;
      expect(bank.getAttribute('aria-labelledby')).toBe(heading.id);
      expect(bank.hasAttribute('aria-label')).toBe(false);
      expect(bank.querySelector('.cutie-gap-text')!.getAttribute('data-identifier')).toBe('A1');
    });

    it('keeps the authored heading level and inline markup', () => {
      const container = transformToContainer(HEADINGS_QTI);

      const heading = container.querySelectorAll('.cutie-gap-match-bank')[1]!.querySelector('h4')!;
      expect(heading.querySelector('em')!.textContent).toBe('found');
    });

    it('leaves the headings out of the content', () => {
      const container = transformToContainer(HEADINGS_QTI);

      const content = container.querySelector('.cutie-gap-match-content')!;
      expect(content.querySelector('h3, h4')).toBeNull();
    });

    it('falls back to an ordinal name for a group without a heading', () => {
      const container = transformToContainer(`
        <qti-gap-match-interaction response-identifier="R1">
          <qti-gap-text identifier="A1" match-max="1" match-group="cause">Cause A</qti-gap-text>
          <qti-gap-text identifier="B1" match-max="1" match-group="effect">Effect A</qti-gap-text>
          <h3 data-for-match-group="cause">Condition</h3>
          <p><qti-gap identifier="GC" match-group="cause"></qti-gap> <qti-gap identifier="GE" match-group="effect"></qti-gap></p>
        </qti-gap-match-interaction>
      `);

      const banks = container.querySelectorAll('.cutie-gap-match-choices--group');
      expect(banks[0]!.hasAttribute('aria-labelledby')).toBe(true);
      expect(banks[1]!.getAttribute('aria-label')).toBe('Word bank 2');
    });

    it('gives a single group its own headed bank', () => {
      const container = transformToContainer(`
        <qti-gap-match-interaction response-identifier="R1">
          <qti-gap-text identifier="A1" match-max="1" match-group="cause">Cause A</qti-gap-text>
          <qti-gap-text identifier="A2" match-max="1" match-group="cause">Cause B</qti-gap-text>
          <h3 data-for-match-group="cause">Condition</h3>
          <p>Fill in <qti-gap identifier="G1" match-group="cause"></qti-gap>.</p>
        </qti-gap-match-interaction>
      `);

      const sections = container.querySelectorAll('.cutie-gap-match-bank');
      expect(sections.length).toBe(1);
      expect(sections[0]!.querySelector('h3')!.textContent).toBe('Condition');
      expect(sections[0]!.querySelectorAll('.cutie-gap-text').length).toBe(2);
    });

    it('drops a heading whose group has no choices', () => {
      const container = transformToContainer(`
        <qti-gap-match-interaction response-identifier="R1">
          <qti-gap-text identifier="A1" match-max="1">Choice A</qti-gap-text>
          <h3 data-for-match-group="unused">Unused</h3>
          <p>Fill in <qti-gap identifier="G1"></qti-gap>.</p>
        </qti-gap-match-interaction>
      `);

      expect(container.querySelector('h3')).toBeNull();
      expect(container.querySelector('.cutie-gap-match-choices--multi-tray')).toBeNull();
    });

    it('drops the headings when a choice in several match-groups keeps the single bank', () => {
      const container = transformToContainer(`
        <qti-gap-match-interaction response-identifier="R1">
          <qti-gap-text identifier="AB" match-max="1" match-group="cause effect">Either</qti-gap-text>
          <qti-gap-text identifier="B1" match-max="1" match-group="effect">Effect A</qti-gap-text>
          <h3 data-for-match-group="cause">Condition</h3>
          <h3 data-for-match-group="effect">Evidence</h3>
          <p><qti-gap identifier="GC" match-group="cause"></qti-gap> <qti-gap identifier="GE" match-group="effect"></qti-gap></p>
        </qti-gap-match-interaction>
      `);

      expect(container.querySelector('h3')).toBeNull();
      expect(container.querySelector('.cutie-gap-match-bank')).toBeNull();
      expect(container.querySelector('[role="listbox"]')!.getAttribute('aria-label')).toBe('Available choices');
      // With no headed bank, the gaps aren't named by a heading either
      expect(container.querySelector('.cutie-gap[data-identifier="GC"]')!.getAttribute('aria-label')).toBe('empty');
    });

    it('names an ungrouped gap with the ungrouped bank heading', () => {
      const container = transformToContainer(`
        <qti-gap-match-interaction response-identifier="R1">
          <qti-gap-text identifier="A1" match-max="1" match-group="cause">Cause A</qti-gap-text>
          <qti-gap-text identifier="U1" match-max="1">Other A</qti-gap-text>
          <h3 data-for-match-group="cause">Condition</h3>
          <h3 data-for-match-group="">Other</h3>
          <p><qti-gap identifier="GC" match-group="cause"></qti-gap> <qti-gap identifier="GU"></qti-gap></p>
        </qti-gap-match-interaction>
      `);

      expect(container.querySelector('.cutie-gap[data-identifier="GU"]')!.getAttribute('aria-label'))
        .toBe('Other, empty');
    });

    it('ignores stray whitespace in a gap match-group when finding its heading', () => {
      const container = transformToContainer(`
        <qti-gap-match-interaction response-identifier="R1">
          <qti-gap-text identifier="A1" match-max="1" match-group="cause">Cause A</qti-gap-text>
          <qti-gap-text identifier="U1" match-max="1">Other A</qti-gap-text>
          <h3 data-for-match-group="cause">Condition</h3>
          <h3 data-for-match-group="">Other</h3>
          <p><qti-gap identifier="GC" match-group=" cause"></qti-gap> <qti-gap identifier="GU"></qti-gap></p>
        </qti-gap-match-interaction>
      `);

      expect(container.querySelector('.cutie-gap[data-identifier="GC"]')!.getAttribute('aria-label'))
        .toBe('Condition, empty');
    });

    it('names each gap with the heading of its word bank', () => {
      const container = transformToContainer(HEADINGS_QTI);

      expect(container.querySelector('.cutie-gap[data-identifier="GC"]')!.getAttribute('aria-label'))
        .toBe('Condition, empty');
      expect(container.querySelector('.cutie-gap[data-identifier="GE"]')!.getAttribute('aria-label'))
        .toBe('Evidence found, empty');
    });

    it('keeps a heading without the data attribute as ordinary content', () => {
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
    // Multiple gaps across two match-groups. This is the contract between the
    // client and the server scorer — the value collected for each filled gap
    // must be a "choiceId gapId" directedPair string.
    const MULTI_GAP_QTI = `
      <qti-gap-match-interaction response-identifier="R1">
        <qti-gap-text identifier="ACT1" match-max="1" match-group="actions">Action 1</qti-gap-text>
        <qti-gap-text identifier="ACT2" match-max="1" match-group="actions">Action 2</qti-gap-text>
        <qti-gap-text identifier="PAR1" match-max="1" match-group="parameters">Parameter 1</qti-gap-text>
        <div class="qti-layout-row">
          <div class="qti-layout-col6"><p>Actions<qti-gap identifier="GA1" match-group="actions"></qti-gap><qti-gap identifier="GA2" match-group="actions"></qti-gap></p></div>
          <div class="qti-layout-col6"><p>Parameters<qti-gap identifier="GP1" match-group="parameters"></qti-gap></p></div>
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

    function place(container: HTMLElement, choiceId: string, gapId: string): void {
      container.querySelector<HTMLElement>(`.cutie-gap-text[data-identifier="${choiceId}"]`)!.click();
      container.querySelector<HTMLElement>(`.cutie-gap[data-identifier="${gapId}"]`)!.click();
    }

    it('collects null when no gaps are filled', () => {
      const container = transformToContainer(MULTI_GAP_QTI);
      document.body.appendChild(container);

      try {
        expect(itemState.collectAll().responses.R1).toBeNull();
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
        expect(itemState.collectAll().responses.R1).toEqual(['ACT1 GA1', 'ACT2 GA2', 'PAR1 GP1']);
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
        expect(itemState.collectAll().responses.R1).toEqual(['ACT1 GA1', 'PAR1 GP1']);

        // Pick the choice back up and return it to its bank.
        const gap = container.querySelector<HTMLElement>('.cutie-gap[data-identifier="GA1"]')!;
        gap.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));

        expect(itemState.collectAll().responses.R1).toEqual(['PAR1 GP1']);
      } finally {
        container.remove();
      }
    });

    it('reflects a moved choice under its new gap', () => {
      const container = transformToContainer(MULTI_GAP_QTI);
      document.body.appendChild(container);

      try {
        place(container, 'ACT1', 'GA1');
        expect(itemState.collectAll().responses.R1).toEqual(['ACT1 GA1']);

        // Pick up from GA1 and drop into GA2 (same match-group).
        container.querySelector<HTMLElement>('.cutie-gap[data-identifier="GA1"]')!.click();
        container.querySelector<HTMLElement>('.cutie-gap[data-identifier="GA2"]')!.click();

        expect(itemState.collectAll().responses.R1).toEqual(['ACT1 GA2']);
      } finally {
        container.remove();
      }
    });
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
    expect(container.querySelector('.cutie-correct-answer-overline')).toBeNull();
  });

  it('restores a response without announcing its placements', () => {
    vi.mocked(announce).mockClear();
    const container = render('', '<qti-default-value><qti-value>C1 G1</qti-value></qti-default-value>');
    expect(container.querySelector('[data-identifier="G1"]')!.textContent).not.toBe('');
    expect(announce).not.toHaveBeenCalled();
  });

  it('shows the correct choice above each gap, described by the gap', () => {
    const container = render(
      '',
      `<qti-default-value><qti-value>C1 G1</qti-value></qti-default-value>
       <qti-correct-response><qti-value>C2 G1</qti-value><qti-value>C1 G2</qti-value></qti-correct-response>`,
    );
    const gaps = Array.from(container.querySelectorAll<HTMLElement>('.cutie-gap'));
    expect(gaps).toHaveLength(2);
    for (const [gap, label] of [[gaps[0]!, 'Choice 2'], [gaps[1]!, 'Choice 1']] as const) {
      const overline = gap.querySelector('.cutie-correct-answer-overline--value')!;
      // Visible value, with a hidden prefix for the description
      expect(overline.querySelector('.cutie-correct-answer-sr-only')!.textContent).toBe('Correct answer: ');
      expect(overline.textContent).toBe(`Correct answer: ${label}`);
      expect(gap.getAttribute('aria-describedby')).toContain(overline.id);
    }
    // The learner's placement is untouched
    expect(gaps[0]!.getAttribute('data-choice-identifier')).toBe('C1');
    expect(gaps[0]!.querySelector('.cutie-gap-content')!.textContent).toBe('Choice 1');
  });

  it('keeps an empty gap with a correct answer focusable after the attempt ends', () => {
    const container = render(
      '',
      `<qti-default-value><qti-value>C1 G1</qti-value></qti-default-value>
       <qti-correct-response><qti-value>C2 G1</qti-value><qti-value>C1 G2</qti-value></qti-correct-response>`,
    );
    itemState.setInteractionState('disabled');

    const emptyGap = container.querySelector<HTMLElement>('.cutie-gap[data-identifier="G2"]')!;
    expect(emptyGap.getAttribute('tabindex')).toBe('0');
    expect(emptyGap.getAttribute('aria-disabled')).toBe('true');
    expect(emptyGap.getAttribute('aria-label')).toBe('empty');
  });
});

describe('gapMatchInteraction gap sizing', () => {
  const GROUPED_QTI = `
    <qti-gap-match-interaction response-identifier="R1">
      <qti-gap-text identifier="S1" match-group="short">at</qti-gap-text>
      <qti-gap-text identifier="S2" match-group="short">atom</qti-gap-text>
      <qti-gap-text identifier="L1" match-group="long">wavelength</qti-gap-text>
      <p><qti-gap identifier="GS" match-group="short"></qti-gap> <qti-gap identifier="GL" match-group="long"></qti-gap></p>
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
