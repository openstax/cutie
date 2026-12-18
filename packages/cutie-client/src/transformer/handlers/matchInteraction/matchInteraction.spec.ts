// cspell:ignore distractors Prospero unstub
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ItemStateImpl } from '../../../state/itemState.js';
import { plainResponses } from '../../../testing/plainValues.js';
import { announce } from '../../../utils/liveRegion.js';
import { createIdScope } from '../../idScope.js';
import { registry } from '../../registry.js';
import type { TransformContext } from '../../types.js';

// Side-effect import to register the handler
import './index.js';

vi.mock('../../../utils/liveRegion.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../utils/liveRegion.js')>()),
  announce: vi.fn(),
}));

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
  const interaction = doc.querySelector('qti-match-interaction')!;

  const context: TransformContext = {
    ids: createIdScope('t'),
    itemState,
    transformChildren: (el: Element) => {
      const frag = document.createDocumentFragment();
      for (const child of Array.from(el.childNodes)) {
        frag.appendChild(child.cloneNode(true));
      }
      return frag;
    },
    ...contextOverrides,
  };

  const handler = registry.getAll().find((r) => r.handler.canHandle(interaction));
  return handler!.handler.transform(interaction, context);
}

const BASIC_MATCH_QTI = `
  <qti-match-interaction response-identifier="R1" max-associations="4">
    <qti-simple-match-set>
      <qti-simple-associable-choice identifier="S1" match-max="1">Source 1</qti-simple-associable-choice>
      <qti-simple-associable-choice identifier="S2" match-max="1">Source 2</qti-simple-associable-choice>
    </qti-simple-match-set>
    <qti-simple-match-set>
      <qti-simple-associable-choice identifier="T1" match-max="1">Target 1</qti-simple-associable-choice>
      <qti-simple-associable-choice identifier="T2" match-max="1">Target 2</qti-simple-associable-choice>
    </qti-simple-match-set>
  </qti-match-interaction>
`;

// The spec's Shakespeare example: every source shares one bank, and each play
// may take up to four characters.
const SHARED_BANK_QTI = `
  <qti-match-interaction response-identifier="R1" max-associations="4">
    <qti-simple-match-set>
      <qti-simple-associable-choice identifier="C" match-max="1">Capulet</qti-simple-associable-choice>
      <qti-simple-associable-choice identifier="D" match-max="1">Demetrius</qti-simple-associable-choice>
      <qti-simple-associable-choice identifier="L" match-max="1">Lysander</qti-simple-associable-choice>
      <qti-simple-associable-choice identifier="P" match-max="1">Prospero</qti-simple-associable-choice>
    </qti-simple-match-set>
    <qti-simple-match-set>
      <qti-simple-associable-choice identifier="M" match-max="4">Midsummer</qti-simple-associable-choice>
      <qti-simple-associable-choice identifier="R" match-max="4">Romeo</qti-simple-associable-choice>
      <qti-simple-associable-choice identifier="T" match-max="4">Tempest</qti-simple-associable-choice>
    </qti-simple-match-set>
  </qti-match-interaction>
`;

// Column banks: source choices carry match-group naming their target column, so
// each column gets its own bank; each target's match-min pre-allocates its slots.
const COLUMN_BANKS_QTI = `
  <qti-match-interaction response-identifier="RB" max-associations="0">
    <qti-simple-match-set>
      <qti-simple-associable-choice identifier="ACT1" match-max="1" match-group="T_ACTIONS">Action 1</qti-simple-associable-choice>
      <qti-simple-associable-choice identifier="ACT2" match-max="1" match-group="T_ACTIONS">Action 2</qti-simple-associable-choice>
      <qti-simple-associable-choice identifier="COND1" match-max="1" match-group="T_CONDITION">Condition 1</qti-simple-associable-choice>
      <qti-simple-associable-choice identifier="COND2" match-max="1" match-group="T_CONDITION">Condition 2</qti-simple-associable-choice>
      <qti-simple-associable-choice identifier="PAR1" match-max="1" match-group="T_PARAMS">Parameter 1</qti-simple-associable-choice>
      <qti-simple-associable-choice identifier="PAR2" match-max="1" match-group="T_PARAMS">Parameter 2</qti-simple-associable-choice>
    </qti-simple-match-set>
    <qti-simple-match-set>
      <qti-simple-associable-choice identifier="T_ACTIONS" match-min="2" match-max="2" fixed="true">Actions to Take</qti-simple-associable-choice>
      <qti-simple-associable-choice identifier="T_CONDITION" match-min="1" match-max="1" fixed="true">Condition</qti-simple-associable-choice>
      <qti-simple-associable-choice identifier="T_PARAMS" match-min="2" match-max="2" fixed="true">Parameters to Monitor</qti-simple-associable-choice>
    </qti-simple-match-set>
  </qti-match-interaction>
`;

const sourceEl = (container: HTMLElement, id: string) =>
  container.querySelector(`.cutie-match-bank .cutie-match-choice[data-identifier="${id}"]`) as HTMLElement;
const slotsFor = (container: HTMLElement, targetId: string) =>
  Array.from(container.querySelectorAll<HTMLElement>(`.cutie-match-slot[data-target-id="${targetId}"]`));
const isFilled = (slot: HTMLElement) => slot.classList.contains('cutie-match-slot--filled');

/** Place a source in the first empty slot of a target column. */
const place = (container: HTMLElement, sourceId: string, targetId: string): void => {
  sourceEl(container, sourceId).click();
  slotsFor(container, targetId).find((slot) => !isFilled(slot))!.click();
};

describe('matchInteraction', () => {
  let itemState: ItemStateImpl;

  beforeEach(() => {
    itemState = new ItemStateImpl();
  });

  const render = (qti: string, cardinality?: string): HTMLElement => {
    const container = document.createElement('div');
    container.appendChild(transformInteraction(createQtiDocument(qti, cardinality), itemState));
    return container;
  };
  const response = () => plainResponses(itemState.collectAll().responses)[
    Object.keys(plainResponses(itemState.collectAll().responses))[0]
  ];

  describe('constraint text rendering', () => {
    it('does not render constraint text when min-associations is absent', () => {
      const container = render(BASIC_MATCH_QTI);
      expect(container.querySelector('.cutie-constraint-text')).toBeNull();
    });

    it('renders "Make between N and M matches." when min-associations > 0 and max differs', () => {
      const container = render(BASIC_MATCH_QTI.replace('max-associations="4"', 'max-associations="4" min-associations="2"'));
      expect(container.querySelector('.cutie-constraint-text')!.textContent).toBe('Make between 2 and 4 matches.');
    });

    it('renders "Make at least 1 match." for min-associations="1" and no max', () => {
      const container = render(BASIC_MATCH_QTI.replace('max-associations="4"', 'max-associations="0" min-associations="1"'));
      expect(container.querySelector('.cutie-constraint-text')!.textContent).toBe('Make at least 1 match.');
    });

    it('describes each choice’s match-min, exact when it equals match-max', () => {
      const container = render(COLUMN_BANKS_QTI.replace(
        'identifier="T_PARAMS" match-min="2" match-max="2"',
        'identifier="T_PARAMS" match-min="1" match-max="2"'
      ));
      expect(container.querySelector('.cutie-constraint-text')!.textContent).toBe(
        'Make 2 matches for Actions to Take. Make 1 match for Condition. Make at least 1 match for Parameters to Monitor.'
      );
    });

    it('sets aria-describedby on container linking to constraint text', () => {
      const container = render(BASIC_MATCH_QTI.replace('max-associations="4"', 'max-associations="4" min-associations="1"'));
      const matchContainer = container.querySelector('.cutie-match-interaction')!;
      const constraintEl = container.querySelector('.cutie-constraint-text')!;
      expect(matchContainer.getAttribute('aria-describedby')).toContain(constraintEl.id);
    });
  });

  describe('error handling', () => {
    it('renders error when response-identifier is missing', () => {
      const container = render(BASIC_MATCH_QTI.replace(' response-identifier="R1"', ''));
      expect(container.querySelector('.cutie-error-display')).not.toBeNull();
      expect(container.querySelector('.cutie-match-interaction')).toBeNull();
    });
  });

  describe('cleanup', () => {
    it('registers a cleanup callback via onCleanup', () => {
      const cleanupFn = vi.fn();
      transformInteraction(createQtiDocument(BASIC_MATCH_QTI), itemState, {
        onCleanup: (cb) => cleanupFn(cb),
      });
      expect(cleanupFn).toHaveBeenCalledWith(expect.any(Function));
    });
  });

  describe('disabled state', () => {
    it('toggles the disabled class with the interaction state', () => {
      const container = render(BASIC_MATCH_QTI);
      const matchContainer = container.querySelector('.cutie-match-interaction')!;

      itemState.setInteractionState('disabled');
      expect(matchContainer.classList.contains('cutie-match-interaction--disabled')).toBe(true);

      itemState.setInteractionState('enabled');
      expect(matchContainer.classList.contains('cutie-match-interaction--disabled')).toBe(false);
    });
  });

  describe('accessor validation', () => {
    it('returns valid:true when there are no constraints', () => {
      render(BASIC_MATCH_QTI);
      expect(itemState.collectAll().valid).toBe(true);
    });

    it('returns valid:false and flags the container when min-associations is not met', () => {
      const container = render(BASIC_MATCH_QTI.replace('max-associations="4"', 'max-associations="4" min-associations="1"'));

      const result = itemState.collectAll();
      expect(result.valid).toBe(false);
      expect(result.invalidCount).toBe(1);
      expect(container.querySelector('.cutie-match-interaction')!.getAttribute('aria-invalid')).toBe('true');
      expect(container.querySelector('.cutie-constraint-text')!.classList.contains('cutie-constraint-error')).toBe(true);
    });

    it('is invalid until every target has its match-min associations', () => {
      const container = render(COLUMN_BANKS_QTI);

      place(container, 'ACT1', 'T_ACTIONS');
      place(container, 'COND1', 'T_CONDITION');
      place(container, 'PAR1', 'T_PARAMS');
      place(container, 'PAR2', 'T_PARAMS');
      expect(itemState.collectAll().valid).toBe(false);

      place(container, 'ACT2', 'T_ACTIONS');
      expect(itemState.collectAll().valid).toBe(true);
    });

    it('announces only the requirements still unmet', () => {
      const container = render(COLUMN_BANKS_QTI);
      place(container, 'ACT1', 'T_ACTIONS');
      place(container, 'ACT2', 'T_ACTIONS');
      place(container, 'PAR1', 'T_PARAMS');
      vi.mocked(announce).mockClear();

      itemState.collectAll();

      expect(announce).toHaveBeenCalledWith(
        expect.anything(),
        'Make 1 match for Condition. Make 2 matches for Parameters to Monitor.',
        'assertive'
      );
      // The constraint text keeps every requirement as a hint
      expect(container.querySelector('.cutie-constraint-text')!.textContent).toBe(
        'Make 2 matches for Actions to Take. Make 1 match for Condition. Make 2 matches for Parameters to Monitor.'
      );
    });

    it('applies match-min to sources too', () => {
      const container = render(BASIC_MATCH_QTI.replace('identifier="S1" match-max="1"', 'identifier="S1" match-min="1" match-max="1"'));
      expect(itemState.collectAll().valid).toBe(false);

      place(container, 'S1', 'T1');
      expect(itemState.collectAll().valid).toBe(true);
    });
  });

  describe('response shape', () => {
    it('submits one pair as a string for a single response', () => {
      const container = render(BASIC_MATCH_QTI, 'single');
      place(container, 'S1', 'T1');
      expect(response()).toBe('S1 T1');
    });

    it('submits one pair as an array for a multiple response', () => {
      const container = render(BASIC_MATCH_QTI);
      place(container, 'S1', 'T1');
      expect(response()).toEqual(['S1 T1']);
    });

    it.each(['single', 'multiple'])('submits null when nothing is matched, for a %s response', (cardinality) => {
      render(BASIC_MATCH_QTI, cardinality);
      expect(response()).toBeNull();
    });
  });

  describe('shared bank', () => {
    it('banks every source together before one column per target', () => {
      const container = render(SHARED_BANK_QTI);

      const matchContainer = container.querySelector('.cutie-match-interaction')!;
      expect(matchContainer.classList.contains('cutie-match-interaction--shared-bank')).toBe(true);

      const body = container.querySelector('.cutie-match-body')!;
      const bank = body.firstElementChild!;
      expect(bank.classList.contains('cutie-match-bank')).toBe(true);
      expect(bank.getAttribute('aria-label')).toBe('Available choices');
      expect(Array.from(bank.querySelectorAll('.cutie-match-choice'), (c) => c.getAttribute('data-identifier')))
        .toEqual(['C', 'D', 'L', 'P']);

      expect(body.lastElementChild!.classList.contains('cutie-match-columns')).toBe(true);
      expect(Array.from(container.querySelectorAll('.cutie-match-target-header'), (h) => h.textContent))
        .toEqual(['Midsummer', 'Romeo', 'Tempest']);
      // Targets are column headers, never choices
      expect(container.querySelectorAll('.cutie-match-choice')).toHaveLength(4);
    });

    it('keeps each header over its slots, with no placeholder in them', () => {
      const container = render(SHARED_BANK_QTI);
      for (const target of container.querySelectorAll('.cutie-match-target')) {
        expect(target.firstElementChild!.classList.contains('cutie-match-target-header')).toBe(true);
      }
      for (const placeholder of container.querySelectorAll('.cutie-match-slot-placeholder')) {
        expect(placeholder.childNodes).toHaveLength(0);
      }
    });

    it('initializes choices with aria-selected="false" and one tabbable choice', () => {
      const container = render(SHARED_BANK_QTI);
      const choices = Array.from(container.querySelectorAll('.cutie-match-choice'));
      expect(choices.every((c) => c.getAttribute('aria-selected') === 'false')).toBe(true);
      expect(choices.map((c) => c.getAttribute('tabindex'))).toEqual(['0', '-1', '-1', '-1']);
    });

    it('restores one tabbable choice when interactions are re-enabled', () => {
      const container = render(SHARED_BANK_QTI);
      const tabbable = () => Array.from(container.querySelectorAll('.cutie-match-choice'))
        .filter((c) => c.getAttribute('tabindex') === '0')
        .map((c) => c.getAttribute('data-identifier'));

      itemState.setInteractionState('disabled');
      expect(tabbable()).toEqual([]);

      itemState.setInteractionState('enabled');
      expect(tabbable()).toEqual(['C']);
    });

    it('starts each column with one empty slot when it has no match-min', () => {
      const container = render(SHARED_BANK_QTI);
      for (const target of ['M', 'R', 'T']) {
        expect(slotsFor(container, target)).toHaveLength(1);
        expect(isFilled(slotsFor(container, target)[0])).toBe(false);
      }
    });

    it('grows one empty slot at a time as a column fills', () => {
      const container = render(SHARED_BANK_QTI);

      place(container, 'D', 'M');
      expect(slotsFor(container, 'M').map(isFilled)).toEqual([true, false]);

      place(container, 'L', 'M');
      expect(slotsFor(container, 'M').map(isFilled)).toEqual([true, true, false]);
      expect(response()).toEqual(['D M', 'L M']);
    });

    it('shrinks back to one empty slot when a placed source is removed', () => {
      const container = render(SHARED_BANK_QTI);
      place(container, 'D', 'M');
      place(container, 'L', 'M');

      const first = slotsFor(container, 'M')[0];
      first.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true }));

      expect(slotsFor(container, 'M').map(isFilled)).toEqual([false, true]);
      expect(response()).toEqual(['L M']);
    });

    it('stops growing at the column’s capacity', () => {
      // R may take only two; max-associations would allow more.
      const container = render(SHARED_BANK_QTI.replace('identifier="R" match-max="4"', 'identifier="R" match-max="2"'));
      place(container, 'C', 'R');
      place(container, 'D', 'R');
      expect(slotsFor(container, 'R').map(isFilled)).toEqual([true, true]);
    });

    it('caps an unbounded column (match-max=0) by max-associations', () => {
      const container = render(SHARED_BANK_QTI
        .replace('identifier="M" match-max="4"', 'identifier="M" match-max="0"')
        .replace('max-associations="4"', 'max-associations="2"'));
      place(container, 'C', 'M');
      place(container, 'D', 'M');
      expect(slotsFor(container, 'M').map(isFilled)).toEqual([true, true]);
    });

    it('caps a column by the sources allowed to pair with it', () => {
      const container = render(SHARED_BANK_QTI.replace('max-associations="4"', 'max-associations="0"'));
      for (const id of ['C', 'D', 'L', 'P']) place(container, id, 'T');
      expect(slotsFor(container, 'T').map(isFilled)).toEqual([true, true, true, true]);
    });

    it('pre-allocates a slot per unit of match-min, then grows past it', () => {
      const container = render(SHARED_BANK_QTI.replace('identifier="M" match-max="4"', 'identifier="M" match-min="2" match-max="4"'));
      expect(slotsFor(container, 'M').map(isFilled)).toEqual([false, false]);

      place(container, 'C', 'M');
      expect(slotsFor(container, 'M').map(isFilled)).toEqual([true, false]);
      place(container, 'D', 'M');
      expect(slotsFor(container, 'M').map(isFilled)).toEqual([true, true, false]);
    });

    it('keeps a reusable source in the bank until its match-max is used up', () => {
      const container = render(SHARED_BANK_QTI.replace('identifier="C" match-max="1"', 'identifier="C" match-max="2"'));
      const capulet = sourceEl(container, 'C');

      place(container, 'C', 'R');
      expect(capulet.getAttribute('aria-disabled')).toBe('false');

      place(container, 'C', 'M');
      expect(capulet.getAttribute('aria-disabled')).toBe('true');
      expect(response()).toEqual(['C R', 'C M']);
    });

    it('does not offer a column a source is already paired with', () => {
      const container = render(SHARED_BANK_QTI.replace('identifier="C" match-max="1"', 'identifier="C" match-max="0"'));
      place(container, 'C', 'R');

      sourceEl(container, 'C').click();
      expect(slotsFor(container, 'R').some((slot) => slot.classList.contains('cutie-match-slot--drop-target'))).toBe(false);
      expect(slotsFor(container, 'M')[0].classList.contains('cutie-match-slot--drop-target')).toBe(true);
    });

    it('greys out a source once it is paired with every column it may join', () => {
      const container = render(SHARED_BANK_QTI.replace(
        'identifier="C" match-max="1"',
        'identifier="C" match-max="0" match-group="R T"'
      ));
      place(container, 'C', 'R');
      expect(sourceEl(container, 'C').getAttribute('aria-disabled')).toBe('false');
      place(container, 'C', 'T');
      expect(sourceEl(container, 'C').getAttribute('aria-disabled')).toBe('true');
    });

    it('enforces match-group restrictions', () => {
      // C may join R or T, not M; D has no match-group, so it may join any column.
      const container = render(SHARED_BANK_QTI.replace('identifier="C" match-max="1"', 'identifier="C" match-max="1" match-group="R T"'));

      place(container, 'C', 'M');
      expect(response()).toBeNull();

      place(container, 'D', 'M');
      expect(response()).toEqual(['D M']);
    });

    it('enforces a target’s own match-group', () => {
      const container = render(SHARED_BANK_QTI.replace('identifier="M" match-max="4"', 'identifier="M" match-max="4" match-group="D L"'));

      place(container, 'C', 'M');
      expect(response()).toBeNull();
      place(container, 'D', 'M');
      expect(response()).toEqual(['D M']);
    });

    it('refuses a placement beyond max-associations', () => {
      const container = render(SHARED_BANK_QTI.replace('max-associations="4"', 'max-associations="1"'));
      place(container, 'C', 'R');

      sourceEl(container, 'D').click();
      expect(slotsFor(container, 'M')[0].classList.contains('cutie-match-slot--drop-target')).toBe(false);
      slotsFor(container, 'M')[0].click();
      expect(response()).toEqual(['C R']);
    });

    // max-associations defaults to 1 (QTI 3 MatchInteraction); a value that
    // isn't a non-negative integer is read as the default
    for (const [label, attribute] of [['without max-associations', ''], ['when max-associations is "abc"', 'max-associations="abc"']]) {
      it(`refuses a second pair ${label}`, () => {
        const container = render(SHARED_BANK_QTI.replace('max-associations="4"', attribute));
        place(container, 'C', 'R');
        place(container, 'D', 'M');
        expect(response()).toEqual(['C R']);
      });
    }

    it('reports no edit when a source moves to another slot in its column', () => {
      const container = render(SHARED_BANK_QTI);
      place(container, 'D', 'M');
      place(container, 'L', 'M');
      const notify = vi.spyOn(itemState, 'notifyResponseChange');

      const [first, , spare] = slotsFor(container, 'M');
      first.click(); // pick D back up
      spare.click(); // and move it to the column's empty slot

      expect(spare.getAttribute('data-source-id')).toBe('D');
      expect(response()).toEqual(['D M', 'L M']);
      expect(notify).not.toHaveBeenCalled();
    });

    it('reports the displaced pair when a source moves onto a filled slot in its column', () => {
      const container = render(SHARED_BANK_QTI);
      place(container, 'D', 'M');
      place(container, 'L', 'M');
      const notify = vi.spyOn(itemState, 'notifyResponseChange');

      const [first, second] = slotsFor(container, 'M');
      first.click(); // pick D back up
      second.click(); // and drop it on L, displacing L

      expect(second.getAttribute('data-source-id')).toBe('D');
      expect(response()).toEqual(['D M']);
      expect(notify).toHaveBeenCalledTimes(1);
    });

    it('moves a placed source to another column', () => {
      const container = render(SHARED_BANK_QTI);
      place(container, 'C', 'R');

      slotsFor(container, 'R')[0].click(); // pick it back up
      slotsFor(container, 'M')[0].click();

      expect(response()).toEqual(['C M']);
      expect(slotsFor(container, 'R').map(isFilled)).toEqual([false]);
    });

    it('names each slot after its column', () => {
      const container = render(SHARED_BANK_QTI);
      expect(slotsFor(container, 'T')[0].getAttribute('aria-label')).toBe('Tempest, slot 1 of 1, empty');
    });

    it('drops the spare empty slot while disabled, and restores it when re-enabled', () => {
      const container = render(SHARED_BANK_QTI.replace('identifier="M" match-max="4"', 'identifier="M" match-min="2" match-max="4"'));
      place(container, 'C', 'R');
      place(container, 'D', 'M');
      place(container, 'L', 'M');

      itemState.setInteractionState('disabled');
      expect(slotsFor(container, 'R').map(isFilled)).toEqual([true]);
      expect(slotsFor(container, 'M').map(isFilled)).toEqual([true, true]);
      // A column with nothing placed keeps no slots at all
      expect(slotsFor(container, 'T')).toHaveLength(0);
      expect(slotsFor(container, 'R')[0].getAttribute('aria-label')).toBe('Romeo, slot 1 of 1, contains Capulet.');

      itemState.setInteractionState('enabled');
      expect(slotsFor(container, 'R').map(isFilled)).toEqual([true, false]);
      expect(slotsFor(container, 'M').map(isFilled)).toEqual([true, true, false]);
      expect(slotsFor(container, 'T').map(isFilled)).toEqual([false]);
    });

    it('keeps the required slots while disabled', () => {
      const container = render(SHARED_BANK_QTI.replace('identifier="M" match-max="4"', 'identifier="M" match-min="2" match-max="4"'));
      itemState.setInteractionState('disabled');
      expect(slotsFor(container, 'M').map(isFilled)).toEqual([false, false]);
    });

    it('fills slots from default values', () => {
      const container = render(`
        <qti-response-declaration identifier="R1" cardinality="multiple" base-type="directedPair">
          <qti-default-value><qti-value>C R</qti-value><qti-value>D M</qti-value></qti-default-value>
        </qti-response-declaration>
        ${SHARED_BANK_QTI}
      `);
      expect(slotsFor(container, 'R')[0].getAttribute('data-source-id')).toBe('C');
      expect(slotsFor(container, 'M')[0].getAttribute('data-source-id')).toBe('D');
      expect(response()).toEqual(['C R', 'D M']);
    });

    it('passes the qti-choices-* class through to the container', () => {
      const container = render(SHARED_BANK_QTI.replace('response-identifier="R1"', 'response-identifier="R1" class="qti-choices-left"'));
      expect(container.querySelector('.cutie-match-interaction')!.classList.contains('qti-choices-left')).toBe(true);
    });

    it('registers the column layout for its column count', () => {
      const addStyle = vi.fn();
      const doc = createQtiDocument(SHARED_BANK_QTI);
      const fragment = transformInteraction(doc, new ItemStateImpl(), {
        styleManager: { addStyle, hasStyle: () => false },
      });

      const interaction = fragment.querySelector('.cutie-match-interaction')!;
      expect(interaction.getAttribute('data-match-columns')).toBe('3');
      const [, css] = addStyle.mock.calls.find(([id]) => id === 'cutie-match-interaction-columns-3')!;
      // Three 15rem columns and two 2rem gaps
      expect(css).toContain('(width < 49rem)');
      expect(css).toContain('grid-template-columns: repeat(3, minmax(0, 1fr))');
    });

    it('returns a picked-up source when the bank background is clicked', () => {
      const container = render(SHARED_BANK_QTI);
      place(container, 'C', 'R');

      slotsFor(container, 'R')[0].click();
      container.querySelector<HTMLElement>('.cutie-match-bank')!.click();

      expect(response()).toBeNull();
    });
  });

  describe('column banks', () => {
    it('renders one column per target with its own bank', () => {
      const container = render(COLUMN_BANKS_QTI);

      const matchContainer = container.querySelector('.cutie-match-interaction')!;
      expect(matchContainer.classList.contains('cutie-match-interaction--column-banks')).toBe(true);
      expect(container.querySelector('.cutie-match-body > .cutie-match-bank')).toBeNull();

      expect(Array.from(container.querySelectorAll('.cutie-match-column > .cutie-match-source > .cutie-match-bank'), (b) => b.getAttribute('data-target-id')))
        .toEqual(['T_ACTIONS', 'T_CONDITION', 'T_PARAMS']);
    });

    it('banks only the sources whose match-group names that column', () => {
      const container = render(COLUMN_BANKS_QTI);
      const idsIn = (targetId: string) => Array.from(
        container.querySelectorAll(`.cutie-match-bank[data-target-id="${targetId}"] .cutie-match-choice`),
        (c) => c.getAttribute('data-identifier')
      );

      expect(idsIn('T_ACTIONS')).toEqual(['ACT1', 'ACT2']);
      expect(idsIn('T_CONDITION')).toEqual(['COND1', 'COND2']);
      expect(idsIn('T_PARAMS')).toEqual(['PAR1', 'PAR2']);
    });

    it('labels each bank by its column’s plain header', () => {
      const container = render(COLUMN_BANKS_QTI);

      const header = container.querySelector('[id="t:match-label:RB:T_ACTIONS"]')!;
      expect(header.classList.contains('cutie-match-target-header')).toBe(true);
      expect(header.textContent).toBe('Actions to Take');

      const bank = container.querySelector('.cutie-match-bank[data-target-id="T_ACTIONS"]')!;
      expect(bank.getAttribute('aria-labelledby')).toBe(header.id);
    });

    it('passes a target’s classes (qti-valign-*) through to its own target area only', () => {
      const container = render(COLUMN_BANKS_QTI.replace(
        'identifier="T_CONDITION" match-min="1"',
        'identifier="T_CONDITION" class="qti-valign-middle" match-min="1"'
      ));
      const centered = Array.from(
        container.querySelectorAll('.qti-valign-middle'),
        (element) => [element.className, element.closest('.cutie-match-column')!.getAttribute('data-target-id')]
      );

      // Not the column, so the column's bank isn't styled by the target's classes
      expect(centered).toEqual([['cutie-match-target qti-valign-middle', 'T_CONDITION']]);
    });

    it('presents each header, then its bank, before its target slots in the DOM', () => {
      const container = render(COLUMN_BANKS_QTI);
      for (const column of container.querySelectorAll('.cutie-match-column')) {
        const order = Array.from(
          column.querySelectorAll('.cutie-match-target-header, .cutie-match-bank, .cutie-match-slots'),
          (el) => el.className
        );
        expect(order).toEqual(['cutie-match-target-header', 'cutie-match-bank', 'cutie-match-slots']);
        expect(column.querySelector('.cutie-match-target .cutie-match-target-header')).toBeNull();
      }
    });

    it('shows the column header in each empty slot, hidden from assistive technology', () => {
      const container = render(COLUMN_BANKS_QTI);
      const slot = container.querySelector('.cutie-match-slot[data-target-id="T_ACTIONS"]')!;
      const placeholder = slot.querySelector('.cutie-match-slot-placeholder')!;

      expect(placeholder.textContent).toBe('Actions to Take');
      expect(placeholder.getAttribute('aria-hidden')).toBe('true');
      // Nothing copied into it (a link, an image) can take focus or be dragged
      expect(placeholder.hasAttribute('inert')).toBe(true);
      expect(placeholder.querySelector('[id]')).toBeNull();
      // The slot's own name still says which target it belongs to
      expect(slot.getAttribute('aria-label')).toMatch(/^Actions to Take, slot 1 of \d+, empty$/);
    });

    it('seeds and restores one tabbable choice per bank', () => {
      const container = render(COLUMN_BANKS_QTI);
      const tabbablePerBank = () =>
        Array.from(container.querySelectorAll('.cutie-match-bank')).map((bank) =>
          Array.from(bank.querySelectorAll('.cutie-match-choice'))
            .filter((c) => c.getAttribute('tabindex') === '0')
            .map((c) => c.getAttribute('data-identifier'))
        );

      expect(tabbablePerBank()).toEqual([['ACT1'], ['COND1'], ['PAR1']]);

      itemState.setInteractionState('disabled');
      expect(tabbablePerBank()).toEqual([[], [], []]);

      itemState.setInteractionState('enabled');
      expect(tabbablePerBank()).toEqual([['ACT1'], ['COND1'], ['PAR1']]);
    });

    it('pre-allocates one slot per unit of each target’s match-min', () => {
      const container = render(COLUMN_BANKS_QTI);
      expect(slotsFor(container, 'T_ACTIONS')).toHaveLength(2);
      expect(slotsFor(container, 'T_CONDITION')).toHaveLength(1);
      expect(slotsFor(container, 'T_PARAMS')).toHaveLength(2);
      expect(slotsFor(container, 'T_ACTIONS').some(isFilled)).toBe(false);
    });

    it('keeps empty slots inert, and out of focus, until a source is in hand', () => {
      const container = render(COLUMN_BANKS_QTI);
      const [empty] = slotsFor(container, 'T_ACTIONS');
      expect(empty.hasAttribute('tabindex')).toBe(false);
      expect(empty.getAttribute('aria-disabled')).toBe('true');

      place(container, 'ACT1', 'T_ACTIONS');
      expect(empty.getAttribute('tabindex')).toBe('0');
      expect(empty.getAttribute('aria-disabled')).toBe('false');
    });

    it('makes only the selected source’s column slots tabbable drop targets', () => {
      const container = render(COLUMN_BANKS_QTI);
      sourceEl(container, 'ACT1').click();

      for (const slot of slotsFor(container, 'T_ACTIONS')) {
        expect(slot.getAttribute('tabindex')).toBe('0');
        expect(slot.classList.contains('cutie-match-slot--drop-target')).toBe(true);
      }
      for (const slot of slotsFor(container, 'T_CONDITION')) {
        expect(slot.hasAttribute('tabindex')).toBe(false);
        expect(slot.getAttribute('aria-disabled')).toBe('true');
        expect(slot.classList.contains('cutie-match-slot--drop-target')).toBe(false);
      }
    });

    it('allows a source to associate only with its own column', () => {
      const container = render(COLUMN_BANKS_QTI);

      place(container, 'ACT1', 'T_ACTIONS');
      sourceEl(container, 'COND1').click();
      slotsFor(container, 'T_ACTIONS')[1].click();

      expect(response()).toEqual(['ACT1 T_ACTIONS']);
    });

    it('fills a slot when a source is placed and leaves the rest open', () => {
      const container = render(COLUMN_BANKS_QTI);
      place(container, 'ACT1', 'T_ACTIONS');

      const slots = slotsFor(container, 'T_ACTIONS');
      expect(slots.map(isFilled)).toEqual([true, false]);
      expect(slots[0].querySelector('.cutie-match-slot-content')!.textContent).toBe('Action 1');
    });

    it('replaces the occupant when a source is placed on a filled slot', () => {
      const container = render(COLUMN_BANKS_QTI);
      place(container, 'COND1', 'T_CONDITION');

      sourceEl(container, 'COND2').click();
      slotsFor(container, 'T_CONDITION')[0].click();

      expect(response()).toEqual(['COND2 T_CONDITION']);
    });

    it('uses a source up once it is paired with its only column, whatever its match-max', () => {
      const container = render(COLUMN_BANKS_QTI.replace('identifier="ACT1" match-max="1"', 'identifier="ACT1" match-max="0"'));
      const [first, second] = slotsFor(container, 'T_ACTIONS');

      place(container, 'ACT1', 'T_ACTIONS');
      place(container, 'ACT2', 'T_ACTIONS');
      expect(sourceEl(container, 'ACT1').getAttribute('aria-disabled')).toBe('true');

      // Placing ACT1 again must not evict ACT2 from the other slot.
      sourceEl(container, 'ACT1').click();
      second.click();
      expect(response()).toEqual(['ACT1 T_ACTIONS', 'ACT2 T_ACTIONS']);
      expect(first.getAttribute('data-source-id')).toBe('ACT1');
      expect(second.getAttribute('data-source-id')).toBe('ACT2');
    });

    it('moves a placed source to another slot in its column', () => {
      const container = render(COLUMN_BANKS_QTI);
      const [first, second] = slotsFor(container, 'T_ACTIONS');

      place(container, 'ACT1', 'T_ACTIONS');
      first.click(); // pick it back up
      second.click();

      expect(isFilled(first)).toBe(false);
      expect(second.getAttribute('data-source-id')).toBe('ACT1');
      expect(response()).toEqual(['ACT1 T_ACTIONS']);
    });

    it('keeps the slot position in its accessible name whether empty or filled', () => {
      const container = render(COLUMN_BANKS_QTI);
      const slot = slotsFor(container, 'T_ACTIONS')[1];
      expect(slot.getAttribute('aria-label')).toBe('Actions to Take, slot 2 of 2, empty');

      sourceEl(container, 'ACT1').click();
      slot.click();
      expect(slot.getAttribute('aria-label')).toMatch(/^Actions to Take, slot 2 of 2, contains Action 1\./);

      slot.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true }));
      expect(slot.getAttribute('aria-label')).toBe('Actions to Take, slot 2 of 2, empty');
      expect(response()).toBeNull();
    });

    it('clears the selection when a picked-up source is removed with Backspace', () => {
      const container = render(COLUMN_BANKS_QTI);
      const [first, second] = slotsFor(container, 'T_ACTIONS');
      place(container, 'ACT1', 'T_ACTIONS');

      first.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      expect(first.classList.contains('cutie-match-slot--selected')).toBe(true);
      first.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true }));

      expect(first.classList.contains('cutie-match-slot--selected')).toBe(false);
      expect(second.classList.contains('cutie-match-slot--drop-target')).toBe(false);

      // Nothing is still held, so activating another slot places nothing.
      second.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      expect(response()).toBeNull();
    });

    it('shows the source’s rich content, not its flattened text, in a filled slot', () => {
      const container = render(COLUMN_BANKS_QTI.replace('>Action 1<', '><img src="a.png" alt="Diagram A"><'));
      const slot = slotsFor(container, 'T_ACTIONS')[0];
      place(container, 'ACT1', 'T_ACTIONS');

      expect(slot.querySelector('.cutie-match-slot-content img')!.getAttribute('alt')).toBe('Diagram A');
      expect(slot.getAttribute('aria-label')).toMatch(/^Actions to Take, slot 1 of 2, contains Diagram A\./);
      // The bank keeps its own copy.
      expect(sourceEl(container, 'ACT1').querySelector('img')).not.toBeNull();
    });

    it('names choices by their text and their images’ alt text together', () => {
      const container = render(COLUMN_BANKS_QTI
        .replace('>Actions to Take<', '><img src="lung.png" alt="Lung diagram"> Region<')
        .replace('>Action 1<', '>Inspect <img src="a.png" alt="the airway"> first<'));
      place(container, 'ACT1', 'T_ACTIONS');

      expect(slotsFor(container, 'T_ACTIONS')[0].getAttribute('aria-label'))
        .toMatch(/^Lung diagram Region, slot 1 of 2, contains Inspect the airway first\./);
      expect(container.querySelector('.cutie-constraint-text')!.textContent)
        .toContain('Make 2 matches for Lung diagram Region.');
    });

    it('keeps placed answers inert when disabled, and reachable for review once read only', () => {
      const container = render(COLUMN_BANKS_QTI);
      const [filled, empty] = slotsFor(container, 'T_ACTIONS');
      place(container, 'ACT1', 'T_ACTIONS');

      // Disabled (a submission pending): nothing focusable
      itemState.setInteractionState('disabled');
      expect(filled.hasAttribute('tabindex')).toBe(false);
      expect(filled.getAttribute('aria-disabled')).toBe('true');

      itemState.setInteractionState('readonly');
      expect(filled.getAttribute('tabindex')).toBe('0');
      expect(filled.getAttribute('aria-disabled')).toBe('true');
      expect(filled.getAttribute('draggable')).toBe('false');
      expect(filled.getAttribute('aria-label')).toBe('Actions to Take, slot 1 of 2, contains Action 1.');
      expect(empty.hasAttribute('tabindex')).toBe(false);
      expect(empty.getAttribute('aria-disabled')).toBe('true');

      itemState.setInteractionState('enabled');
      expect(filled.getAttribute('aria-disabled')).toBe('false');
      expect(filled.getAttribute('draggable')).toBe('true');
      expect(filled.getAttribute('aria-label')).toMatch(/Press Enter to pick up/);
    });

    it('banks distractors beyond the target capacity', () => {
      const container = render(COLUMN_BANKS_QTI.replace(
        '<qti-simple-associable-choice identifier="COND1"',
        '<qti-simple-associable-choice identifier="ACT3" match-max="1" match-group="T_ACTIONS">Action 3</qti-simple-associable-choice>\n<qti-simple-associable-choice identifier="COND1"'
      ));

      expect(slotsFor(container, 'T_ACTIONS')).toHaveLength(2);
      expect(container.querySelectorAll('.cutie-match-bank[data-target-id="T_ACTIONS"] .cutie-match-choice')).toHaveLength(3);
    });

    describe('drag and drop', () => {
      /** A fake drag data store that records what a dragstart puts in it. */
      const fakeDataTransfer = () => {
        const calls: { method: 'clearData' | 'setData'; type?: string; value?: string }[] = [];
        return {
          calls,
          clearData(type?: string) { calls.push({ method: 'clearData', type }); },
          setData(type: string, value: string) { calls.push({ method: 'setData', type, value }); },
        };
      };
      const drag = (el: HTMLElement, type: string, dataTransfer: object = fakeDataTransfer()): Event => {
        const event = new Event(type, { bubbles: true, cancelable: true });
        Object.defineProperty(event, 'dataTransfer', { value: dataTransfer });
        el.dispatchEvent(event);
        return event;
      };

      it('places a source dragged from its own bank', () => {
        const container = render(COLUMN_BANKS_QTI);
        const source = sourceEl(container, 'ACT1');

        drag(source, 'dragstart');
        drag(slotsFor(container, 'T_ACTIONS')[0], 'drop');
        drag(source, 'dragend');

        expect(response()).toEqual(['ACT1 T_ACTIONS']);
      });

      it('returns a source dragged from its slot onto the bank', () => {
        const container = render(COLUMN_BANKS_QTI);
        const slot = slotsFor(container, 'T_ACTIONS')[0];
        place(container, 'ACT1', 'T_ACTIONS');

        drag(slot, 'dragstart');
        drag(container.querySelector<HTMLElement>('.cutie-match-bank[data-target-id="T_ACTIONS"]')!, 'drop');
        drag(slot, 'dragend');

        expect(response()).toBeNull();
      });

      it('ignores a drop that did not start in this interaction', () => {
        const container = render(COLUMN_BANKS_QTI);
        const [, second] = slotsFor(container, 'T_ACTIONS');
        place(container, 'ACT1', 'T_ACTIONS');

        // A drop with no tracked drag
        drag(second, 'drop');

        expect(isFilled(second)).toBe(false);
        expect(response()).toEqual(['ACT1 T_ACTIONS']);
      });

      it('puts no text, link or ids in the drag data', () => {
        const container = render(COLUMN_BANKS_QTI);
        const source = sourceEl(container, 'ACT1');
        const fromBank = fakeDataTransfer();
        drag(source, 'dragstart', fromBank);
        drag(source, 'dragend');

        place(container, 'ACT2', 'T_ACTIONS');
        const slot = slotsFor(container, 'T_ACTIONS')[0];
        const fromSlot = fakeDataTransfer();
        drag(slot, 'dragstart', fromSlot);
        drag(slot, 'dragend');

        for (const { calls } of [fromBank, fromSlot]) {
          expect(calls.length).toBeGreaterThan(0);
          const types = calls.map((call) => call.type);
          expect(types).not.toContain('text/plain');
          expect(types).not.toContain('text/uri-list');
          for (const { value = '' } of calls) {
            expect(value).not.toMatch(/ACT1|ACT2|T_ACTIONS/);
          }
        }
      });

      it.each(['disabled', 'readonly'] as const)('cancels a drag from a filled slot while %s', (state) => {
        const container = render(COLUMN_BANKS_QTI);
        place(container, 'ACT1', 'T_ACTIONS');
        const slot = slotsFor(container, 'T_ACTIONS')[0];
        itemState.setInteractionState(state);

        expect(drag(slot, 'dragstart').defaultPrevented).toBe(true);
      });
    });

    describe('with other interactions on the page', () => {
      // Document click handlers only see clicks on attached elements.
      const attached: HTMLElement[] = [];
      const renderAttached = (qti = COLUMN_BANKS_QTI): HTMLElement => {
        const container = render(qti);
        document.body.appendChild(container);
        attached.push(container);
        return container;
      };
      afterEach(() => {
        attached.splice(0).forEach((el) => el.remove());
      });

      const isSelected = (container: HTMLElement, id: string) =>
        sourceEl(container, id).classList.contains('cutie-match-choice--selected');

      it('returns focus to the source in its bank when its slot is emptied with Backspace', () => {
        const container = renderAttached();
        place(container, 'ACT2', 'T_ACTIONS');
        const [slot] = slotsFor(container, 'T_ACTIONS');
        slot.focus();

        slot.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true }));

        expect(document.activeElement).toBe(sourceEl(container, 'ACT2'));
        expect(sourceEl(container, 'ACT2').getAttribute('tabindex')).toBe('0');
        expect(sourceEl(container, 'ACT1').getAttribute('tabindex')).toBe('-1');
      });

      it('returns focus to the selected source when Escape is pressed on an empty slot', () => {
        const container = renderAttached();
        sourceEl(container, 'ACT1').click();
        const [slot] = slotsFor(container, 'T_ACTIONS');
        slot.focus();

        slot.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

        expect(slot.hasAttribute('tabindex')).toBe(false);
        expect(document.activeElement).toBe(sourceEl(container, 'ACT1'));
      });

      it('lets slot clicks reach document click handlers', () => {
        const container = renderAttached();
        const onDocumentClick = vi.fn();
        document.addEventListener('click', onDocumentClick);

        slotsFor(container, 'T_ACTIONS')[0].click();
        document.removeEventListener('click', onDocumentClick);

        expect(onDocumentClick).toHaveBeenCalledTimes(1);
      });

      it('clears the selection when a choice or slot in another interaction is clicked', () => {
        const a = renderAttached();
        const b = renderAttached(COLUMN_BANKS_QTI.replace('response-identifier="RB"', 'response-identifier="RB2"'));

        sourceEl(a, 'ACT1').click();
        slotsFor(b, 'T_ACTIONS')[0].click();
        expect(isSelected(a, 'ACT1')).toBe(false);
        expect(slotsFor(a, 'T_ACTIONS')[0].classList.contains('cutie-match-slot--drop-target')).toBe(false);

        sourceEl(a, 'ACT1').click();
        sourceEl(b, 'ACT2').click();
        expect(isSelected(a, 'ACT1')).toBe(false);
      });

      it('keeps the selection when its own slot or bank is clicked', () => {
        const container = renderAttached();
        sourceEl(container, 'ACT1').click();

        // A slot that can't take ACT1 leaves the selection in place.
        slotsFor(container, 'T_CONDITION')[0].click();
        container.querySelector<HTMLElement>('.cutie-match-bank[data-target-id="T_ACTIONS"]')!.click();

        expect(isSelected(container, 'ACT1')).toBe(true);
      });
    });

    describe('shares one bank when the match-groups do not partition the sources', () => {
      const expectShared = (container: HTMLElement): void => {
        expect(container.querySelector('.cutie-match-interaction--shared-bank')).not.toBeNull();
        expect(container.querySelectorAll('.cutie-match-bank')).toHaveLength(1);
        // Every source is still rendered — none are dropped.
        expect(container.querySelectorAll('.cutie-match-bank .cutie-match-choice')).toHaveLength(6);
      };

      it('when a source has no match-group', () => {
        expectShared(render(COLUMN_BANKS_QTI.replace(' match-group="T_CONDITION">Condition 2', '>Condition 2')));
      });

      it('when a source names a target that does not exist', () => {
        expectShared(render(COLUMN_BANKS_QTI.replace('match-group="T_CONDITION">Condition 2', 'match-group="T_NOPE">Condition 2')));
      });

      it('when a source names more than one target', () => {
        expectShared(render(COLUMN_BANKS_QTI.replace(
          'match-group="T_CONDITION">Condition 2',
          'match-group="T_CONDITION T_PARAMS">Condition 2'
        )));
      });

      it('when a target is named by no source', () => {
        const container = render(COLUMN_BANKS_QTI.replace(
          /(<\/qti-simple-match-set>\s*<\/qti-match-interaction>)/,
          '<qti-simple-associable-choice identifier="T_EXTRA" match-max="1">Extra</qti-simple-associable-choice>$1'
        ));
        expectShared(container);
        expect(container.querySelector('.cutie-match-column[data-target-id="T_EXTRA"]')).not.toBeNull();
      });
    });
  });
});

describe('matchInteraction evaluation', () => {
  let itemState: ItemStateImpl;

  beforeEach(() => {
    itemState = new ItemStateImpl();
  });

  function render(interaction: string, interactionAttrs: string, declaration: string): HTMLElement {
    const responseIdentifier = /response-identifier="(\w+)"/.exec(interaction)![1];
    const doc = createQtiDocument(`
      <qti-response-declaration identifier="${responseIdentifier}" cardinality="multiple" base-type="directedPair">
        ${declaration}
      </qti-response-declaration>
      ${interaction.replace(
        `response-identifier="${responseIdentifier}"`,
        `response-identifier="${responseIdentifier}" ${interactionAttrs}`
      )}
    `);
    const container = document.createElement('div');
    container.appendChild(transformInteraction(doc, itemState));
    return container;
  }

  const column = (container: HTMLElement, targetId: string) =>
    container.querySelector<HTMLElement>(`.cutie-match-column[data-target-id="${targetId}"]`)!;
  /** The text of the marks in a column's slots, then its key, in order */
  const marksIn = (container: HTMLElement, targetId: string) =>
    Array.from(column(container, targetId).querySelectorAll(
      ':is(.cutie-match-slots, .cutie-match-key) .cutie-answer-mark'
    )).map((mark) => mark.textContent!.replace('\u2060', ''));

  it('renders nothing when there is no correct response', () => {
    const container = render(BASIC_MATCH_QTI, '', '<qti-default-value><qti-value>S1 T1</qti-value></qti-default-value>');
    expect(container.querySelector('.cutie-answer-mark')).toBeNull();
  });

  it('restores a response without announcing its placements', () => {
    vi.mocked(announce).mockClear();
    render(BASIC_MATCH_QTI, '', '<qti-default-value><qti-value>S1 T1</qti-value></qti-default-value>');
    expect(announce).not.toHaveBeenCalledWith(expect.anything(), expect.stringContaining('placed'));
  });

  it('marks each placed source, and draws each source a column is missing, labelled, by displayed labels', () => {
    const container = render(
      BASIC_MATCH_QTI,
      '',
      `<qti-default-value><qti-value>S1 T2</qti-value></qti-default-value>
       <qti-correct-response><qti-value>S1 T1</qti-value><qti-value>S2 T1</qti-value></qti-correct-response>`,
    );
    expect(marksIn(container, 'T1')).toEqual(['Correct answer, Source 1.', 'Correct answer, Source 2.']);
    // A placed source outside the key: its slot gets its state, and no words
    expect(marksIn(container, 'T2')).toEqual([]);
    expect(column(container, 'T2').querySelector<HTMLElement>('.cutie-match-slot--filled')!.dataset.cutieAnswer).toBe('yours');
    // Sources carry no mark of their own
    expect(container.querySelector('.cutie-match-bank .cutie-answer-mark')).toBeNull();
  });

  describe('core\'s stamps', () => {
    /* S1 and S2 go in T1 or T2, either way round; the learner swapped them in T1 */
    const swapped = (t1: string, t2: string) => render(
      BASIC_MATCH_QTI
        .replace('<qti-simple-associable-choice identifier="T1"', `<qti-simple-associable-choice identifier="T1" ${t1}`)
        .replace('<qti-simple-associable-choice identifier="T2"', `<qti-simple-associable-choice identifier="T2" ${t2}`),
      '',
      `<qti-default-value><qti-value>S2 T1</qti-value></qti-default-value>
       <qti-correct-response><qti-value>S1 T1</qti-value><qti-value>S2 T2</qti-value></qti-correct-response>`,
    );

    it('marks a placed source core credits as correct, and shows as missing only what core shows', () => {
      const container = swapped('data-cutie-key-match="S2" data-cutie-key-answer=""', 'data-cutie-key-answer="S1"');
      expect(marksIn(container, 'T1')).toEqual(['Correct.']);
      expect(column(container, 'T1').querySelector('.cutie-match-key')).toBeNull();
      expect(marksIn(container, 'T2')).toEqual(['Correct answer, Source 1.']);
    });

    it('grades only the sources a target\'s stamps list', () => {
      const container = swapped('data-cutie-key-match="S1" data-cutie-key-answer=""', 'data-cutie-key-answer="S1"');
      expect(column(container, 'T1').querySelector<HTMLElement>('.cutie-match-slot--filled')!.dataset.cutieAnswer).toBe('yours');
    });

    it('grades each placed source by the stamp that lists it', () => {
      for (const [stamp, grade, text] of [
        ['data-cutie-key-partial="S2"', 'partial', 'Partially correct.'],
        ['data-cutie-key-mismatch="S2"', 'incorrect', 'Incorrect.'],
      ]) {
        document.body.replaceChildren();
        const container = swapped(`data-cutie-key-match="S1" ${stamp} data-cutie-key-answer="S1"`, 'data-cutie-key-answer=""');
        const slot = column(container, 'T1').querySelector<HTMLElement>('.cutie-match-slot--filled')!;
        expect(slot.dataset.cutieAnswer).toBe(`yours-${grade}`);
        expect(marksIn(container, 'T1')).toEqual([text, 'Correct answer, Source 1.']);
        // Words beside the icon: a slot has room for them
        expect(slot.previousElementSibling!.querySelector(`.cutie-answer-grade--${grade} svg`)).not.toBeNull();
        expect(slot.previousElementSibling!.querySelector('.cutie-answer-grade--icon-only')).toBeNull();
      }
    });

    it('shows the correct response without core\'s stamps', () => {
      const container = swapped('', '');
      expect(marksIn(container, 'T1')).toEqual(['Correct answer, Source 1.']);
      expect(marksIn(container, 'T2')).toEqual(['Correct answer, Source 2.']);
    });
  });

  it('draws the sources a column is missing in a key after its slots, not among them', () => {
    const container = render(
      BASIC_MATCH_QTI,
      '',
      `<qti-default-value><qti-value>S1 T2</qti-value></qti-default-value>
       <qti-correct-response><qti-value>S1 T1</qti-value><qti-value>S2 T1</qti-value></qti-correct-response>`,
    );
    const slots = column(container, 'T1').querySelector('.cutie-match-slots')!;
    const key = column(container, 'T1').querySelector('.cutie-match-key')!;

    expect(slots.querySelector('.cutie-answer-mark')).toBeNull();
    expect(key.previousElementSibling).toBe(slots);
    expect(key.querySelectorAll(':scope > .cutie-answer-mark')).toHaveLength(2);
    // The slots' group is still described by what it's missing
    const describedBy = slots.getAttribute('aria-describedby')!.split(' ');
    expect(Array.from(key.children, (mark) => mark.id).every((id) => describedBy.includes(id))).toBe(true);
    // A column missing nothing gets no key
    expect(column(container, 'T2').querySelector('.cutie-match-key')).toBeNull();
  });

  it('keeps rich source labels (an image) in a missing source\'s mark', () => {
    const container = render(
      BASIC_MATCH_QTI.replace('>Source 1<', '><img src="s1.png" alt="Source one"/><'),
      '',
      '<qti-correct-response><qti-value>S1 T1</qti-value><qti-value>S2 T1</qti-value></qti-correct-response>',
    );
    const mark = column(container, 'T1').querySelector('.cutie-match-key > .cutie-answer-mark')!;
    const img = mark.querySelector('.cutie-answer-value img')!;
    expect(img.getAttribute('alt')).toBe('Source one');
    // One mark per source: the label, then the source in a slot-shaped box
    const values = Array.from(mark.querySelectorAll('.cutie-answer-value--slot'));
    expect(values.map((value) => value.textContent)).toEqual(['']);
    expect(marksIn(container, 'T1')).toEqual(['Correct answer, .', 'Correct answer, Source 2.']);
  });

  it('makes every source option aria-disabled while read only, and restores them', () => {
    const container = render(
      BASIC_MATCH_QTI,
      '',
      `<qti-default-value><qti-value>S1 T1</qti-value></qti-default-value>
       <qti-correct-response><qti-value>S1 T1</qti-value></qti-correct-response>`,
    );
    const options = () => Array.from(container.querySelectorAll('.cutie-match-bank [role="option"]'));
    itemState.setInteractionState('readonly');
    expect(options().every((option) => option.getAttribute('aria-disabled') === 'true')).toBe(true);
    itemState.setInteractionState('enabled');
    expect(options().some((option) => option.getAttribute('aria-disabled') === 'false')).toBe(true);
  });

  it('describes each filled slot by its own mark', () => {
    const container = render(
      BASIC_MATCH_QTI.replace('identifier="T1"', 'identifier="T1" data-cutie-key-match="S1"'),
      '',
      `<qti-default-value><qti-value>S1 T1</qti-value></qti-default-value>
       <qti-correct-response><qti-value>S1 T1</qti-value></qti-correct-response>`,
    );
    const slot = column(container, 'T1').querySelector<HTMLElement>('.cutie-match-slot--filled')!;
    const mark = slot.previousElementSibling!;
    expect(slot.getAttribute('aria-describedby')).toContain(mark.id);
    // Shown and read "Correct", as on an option box
    expect(mark.querySelector('.cutie-answer-tag')!.textContent).toBe('Correct.');
  });

  it('grades each filled slot, and draws its state on the slot', () => {
    const container = render(
      COLUMN_BANKS_QTI
        .replace('identifier="T_ACTIONS"', 'identifier="T_ACTIONS" data-cutie-key-match="ACT1"')
        .replace('identifier="T_PARAMS"', 'identifier="T_PARAMS" data-cutie-key-mismatch="PAR1"'),
      '',
      `<qti-default-value><qti-value>ACT1 T_ACTIONS</qti-value><qti-value>PAR1 T_PARAMS</qti-value></qti-default-value>
       <qti-correct-response>
         <qti-value>ACT1 T_ACTIONS</qti-value>
         <qti-value>ACT2 T_ACTIONS</qti-value>
         <qti-value>COND1 T_CONDITION</qti-value>
         <qti-value>PAR2 T_PARAMS</qti-value>
       </qti-correct-response>`,
    );
    // A placement says its grade, as an option box does
    expect(marksIn(container, 'T_ACTIONS')).toEqual(['Correct.', 'Correct answer, Action 2.']);
    expect(marksIn(container, 'T_CONDITION')).toEqual(['Correct answer, Condition 1.']);
    expect(marksIn(container, 'T_PARAMS')).toEqual(['Incorrect.', 'Correct answer, Parameter 2.']);

    const slots = Array.from(column(container, 'T_ACTIONS').querySelectorAll<HTMLElement>('.cutie-match-slot'));
    expect(slots.map((slot) => slot.dataset.cutieAnswer)).toEqual(['yours-correct', undefined]);
    // Each mark comes before its slot (read first), in the tree and not hidden
    expect(slots[0]!.previousElementSibling!.classList.contains('cutie-answer-mark')).toBe(true);
    expect(container.querySelector('.cutie-answer-mark[aria-hidden]')).toBeNull();
  });
});


describe('matchInteraction tabular (qti-match-tabular)', () => {
  let itemState: ItemStateImpl;

  beforeEach(() => {
    itemState = new ItemStateImpl();
  });

  // Mounted, so a click on an input changes it as in a browser
  afterEach(() => {
    document.body.replaceChildren();
    vi.unstubAllGlobals();
  });

  const tabular = (
    {
      rowMax = '1', colMax = '0', maxAssociations = '0', classes = '', attrs = '', rowGroups = {},
      ids = ['F1', 'F2', 'F3'],
    }:
    {
      rowMax?: string; colMax?: string; maxAssociations?: string; classes?: string; attrs?: string;
      rowGroups?: Record<string, string>; ids?: string[];
    } = {}
  ) => `
    <qti-match-interaction response-identifier="R1" class="qti-match-tabular ${classes}" max-associations="${maxAssociations}" ${attrs}>
      <qti-prompt>Classify each finding</qti-prompt>
      <qti-simple-match-set>
        <qti-simple-associable-choice identifier="${ids[0]}" match-max="${rowMax}" ${rowGroups.F1 ? `match-group="${rowGroups.F1}"` : ''}>Fever</qti-simple-associable-choice>
        <qti-simple-associable-choice identifier="${ids[1]}" match-max="${rowMax}">Cough</qti-simple-associable-choice>
        <qti-simple-associable-choice identifier="${ids[2]}" match-max="${rowMax}">Rash</qti-simple-associable-choice>
      </qti-simple-match-set>
      <qti-simple-match-set>
        <qti-simple-associable-choice identifier="IND" match-max="${colMax}">Indicated</qti-simple-associable-choice>
        <qti-simple-associable-choice identifier="NOT" match-max="${colMax}">Not indicated</qti-simple-associable-choice>
      </qti-simple-match-set>
    </qti-match-interaction>
  `;

  const render = (interaction: string, declaration = ''): HTMLElement => {
    const doc = createQtiDocument(`
      <qti-response-declaration identifier="R1" cardinality="multiple" base-type="directedPair">
        ${declaration}
      </qti-response-declaration>
      ${interaction}
    `);
    const container = document.createElement('div');
    container.appendChild(transformInteraction(doc, itemState));
    document.body.appendChild(container);
    return container;
  };

  const cell = (container: HTMLElement, sourceId: string, targetId: string) =>
    container.querySelector<HTMLInputElement>(`.cutie-match-table input[value="${sourceId} ${targetId}"]`)!;
  const response = () => plainResponses(itemState.collectAll().responses).R1;
  const idsText = (container: HTMLElement, input: HTMLInputElement, attribute: string) =>
    (input.getAttribute(attribute) ?? '').split(' ').filter(Boolean)
      .map((id) => container.querySelector(`[id="${id}"]`)!.textContent!.trim())
      .join(' ');
  const nameOf = (container: HTMLElement, input: HTMLInputElement) => idsText(container, input, 'aria-labelledby');
  const descriptionOf = (container: HTMLElement, input: HTMLInputElement) => idsText(container, input, 'aria-describedby');
  const unavailable = (input: HTMLInputElement) => input.getAttribute('aria-disabled') === 'true';

  describe('rendering', () => {
    it('draws a table with a row per source and a column per target', () => {
      const container = render(tabular());
      const table = container.querySelector('.cutie-match-table')!;
      expect(container.querySelector('.cutie-match-bank')).toBeNull();
      expect(container.querySelector('.cutie-match-interaction--tabular')).not.toBeNull();

      const columnHeaders = Array.from(table.querySelectorAll('thead th[scope="col"]'), (th) => th.textContent);
      expect(columnHeaders).toEqual(['Indicated', 'Not indicated']);
      const rowHeaders = Array.from(table.querySelectorAll('tbody th[scope="row"]'), (th) => th.textContent);
      expect(rowHeaders).toEqual(['Fever', 'Cough', 'Rash']);
      expect(table.querySelectorAll('tbody input')).toHaveLength(6);
    });

    it('names each input by its row and column headers', () => {
      const container = render(tabular());
      expect(nameOf(container, cell(container, 'F2', 'NOT'))).toBe('Cough Not indicated');
    });

    it('makes a row with a match-max of 1 a radio group', () => {
      const container = render(tabular());
      const inputs = [cell(container, 'F1', 'IND'), cell(container, 'F1', 'NOT')];
      expect(inputs.map((input) => input.type)).toEqual(['radio', 'radio']);
      expect(inputs[0].name).toBe(inputs[1].name);
      expect(inputs[0].name).not.toBe(cell(container, 'F2', 'IND').name);
    });

    it('makes any other row checkboxes', () => {
      const container = render(tabular({ rowMax: '0' }));
      expect(cell(container, 'F1', 'IND').type).toBe('checkbox');
    });

    it('makes a row checkboxes when a column it may choose can fill up', () => {
      // A checked radio can't be unchecked, so a full column could stop the row switching
      const container = render(tabular({ colMax: '1' }));
      expect(cell(container, 'F1', 'IND').type).toBe('checkbox');
    });

    it('keeps a row a radio group when every column it may choose can hold every row', () => {
      const container = render(tabular({ colMax: '3' }));
      expect(cell(container, 'F1', 'IND').type).toBe('radio');
    });

    it('makes a row checkboxes when max-associations can be reached', () => {
      // A checked radio couldn't give the only allowed match to another row
      const container = render(tabular({ maxAssociations: '2' }));
      expect(cell(container, 'F1', 'IND').type).toBe('checkbox');
    });

    it('keeps a row a radio group when max-associations allows every row a match', () => {
      const container = render(tabular({ maxAssociations: '3' }));
      expect(cell(container, 'F1', 'IND').type).toBe('radio');
    });

    it('ignores columns match-group excludes from the row', () => {
      // NOT can't fill, and F1 may only choose it
      const container = render(tabular({ rowGroups: { F1: 'NOT' } }).replace(
        'identifier="IND" match-max="0"', 'identifier="IND" match-max="1"'
      ));
      expect(cell(container, 'F1', 'NOT').type).toBe('radio');
      expect(cell(container, 'F2', 'NOT').type).toBe('checkbox');
    });

    it('leaves the top-left cell empty without data-first-column-header', () => {
      const container = render(tabular());
      const corner = container.querySelector('thead tr')!.firstElementChild!;
      expect(corner.tagName).toBe('TD');
      expect(corner.textContent).toBe('');
    });

    it('puts data-first-column-header in the top-left header cell', () => {
      const container = render(tabular({ attrs: 'data-first-column-header="Finding"' }));
      const corner = container.querySelector('thead tr')!.firstElementChild!;
      expect(corner.tagName).toBe('TH');
      expect(corner.getAttribute('scope')).toBe('col');
      expect(corner.textContent).toBe('Finding');
    });

    it('keeps the column headers naming the inputs under qti-header-hidden', () => {
      const container = render(tabular({ classes: 'qti-header-hidden' }));
      expect(container.querySelector('.cutie-match-interaction.qti-header-hidden')).not.toBeNull();
      expect(nameOf(container, cell(container, 'F1', 'IND'))).toBe('Fever Indicated');
    });

    it('warns about identifiers shared by more than one choice', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      render(tabular({ ids: ['F1', 'F1', 'IND'] }));
      expect(warn).toHaveBeenCalledWith('qti-match-interaction has more than one choice with identifier "F1"');
      expect(warn).toHaveBeenCalledWith('qti-match-interaction has more than one choice with identifier "IND"');
      warn.mockRestore();
    });
  });

  describe('responding', () => {
    it('replaces a radio row\'s pair when another cell is chosen', () => {
      const container = render(tabular());
      cell(container, 'F1', 'IND').click();
      cell(container, 'F2', 'NOT').click();
      expect(response()).toEqual(['F1 IND', 'F2 NOT']);

      cell(container, 'F1', 'NOT').click();
      expect(response()).toEqual(['F2 NOT', 'F1 NOT']);
      expect(cell(container, 'F1', 'IND').checked).toBe(false);
    });

    it('toggles checkbox pairs', () => {
      const container = render(tabular({ rowMax: '0' }));
      cell(container, 'F1', 'IND').click();
      cell(container, 'F1', 'NOT').click();
      expect(response()).toEqual(['F1 IND', 'F1 NOT']);

      cell(container, 'F1', 'IND').click();
      expect(response()).toEqual(['F1 NOT']);
    });

    it('reports each edit once', () => {
      const container = render(tabular());
      const notify = vi.spyOn(itemState, 'notifyResponseChange');
      cell(container, 'F1', 'IND').click();
      cell(container, 'F1', 'NOT').click();
      expect(notify).toHaveBeenCalledTimes(2);
    });

    it('restores the default response, however its values are spaced', () => {
      const container = render(
        tabular(),
        '<qti-default-value><qti-value> F1  NOT </qti-value><qti-value>F3 IND</qti-value></qti-default-value>'
      );
      expect(cell(container, 'F1', 'NOT').checked).toBe(true);
      expect(cell(container, 'F3', 'IND').checked).toBe(true);
      expect(response()).toEqual(['F1 NOT', 'F3 IND']);
    });
  });

  describe('association limits', () => {
    it('makes the rest of a column unavailable once its match-max is used', () => {
      const container = render(tabular({ colMax: '1' }));
      cell(container, 'F1', 'IND').click();
      expect(unavailable(cell(container, 'F2', 'IND'))).toBe(true);
      expect(unavailable(cell(container, 'F3', 'IND'))).toBe(true);
      expect(unavailable(cell(container, 'F2', 'NOT'))).toBe(false);

      // Unchecking the row's cell frees the column
      cell(container, 'F1', 'IND').click();
      expect(unavailable(cell(container, 'F2', 'IND'))).toBe(false);
    });

    it('keeps an unavailable cell focusable, described by why it is unavailable', () => {
      const container = render(tabular({ colMax: '1' }));
      cell(container, 'F1', 'IND').click();
      const blocked = cell(container, 'F2', 'IND');
      expect(blocked.disabled).toBe(false);
      expect(descriptionOf(container, blocked)).toBe('Indicated already has its maximum number of matches.');

      cell(container, 'F1', 'IND').click();
      expect(blocked.hasAttribute('aria-describedby')).toBe(false);
    });

    it('refuses a click on an unavailable cell, and announces why', () => {
      const container = render(tabular({ colMax: '1' }));
      cell(container, 'F1', 'IND').click();
      const notify = vi.spyOn(itemState, 'notifyResponseChange');
      vi.mocked(announce).mockClear();

      cell(container, 'F2', 'IND').click();
      expect(cell(container, 'F2', 'IND').checked).toBe(false);
      expect(response()).toEqual(['F1 IND']);
      expect(notify).not.toHaveBeenCalled();
      expect(announce).toHaveBeenCalledWith(expect.anything(), 'Indicated already has its maximum number of matches.');
    });

    it('lets every row be corrected after its columns fill', () => {
      const container = render(tabular({ colMax: '1' }));
      cell(container, 'F1', 'IND').click();
      cell(container, 'F2', 'NOT').click();

      // Swap the two rows' answers
      cell(container, 'F1', 'IND').click();
      cell(container, 'F2', 'NOT').click();
      cell(container, 'F1', 'NOT').click();
      cell(container, 'F2', 'IND').click();
      expect(response()).toEqual(['F1 NOT', 'F2 IND']);
    });

    it('lets the only allowed match move to another row at max-associations', () => {
      const container = render(tabular({ maxAssociations: '1' }));
      cell(container, 'F1', 'IND').click();
      expect(descriptionOf(container, cell(container, 'F2', 'IND'))).toBe('The maximum number of matches has been made.');

      cell(container, 'F1', 'IND').click();
      cell(container, 'F2', 'NOT').click();
      expect(response()).toEqual(['F2 NOT']);
    });

    it('makes unchosen checkboxes unavailable at max-associations', () => {
      const container = render(tabular({ rowMax: '0', maxAssociations: '2' }));
      cell(container, 'F1', 'IND').click();
      cell(container, 'F1', 'NOT').click();
      expect(unavailable(cell(container, 'F2', 'IND'))).toBe(true);
      // A chosen cell can still be unchosen
      expect(unavailable(cell(container, 'F1', 'IND'))).toBe(false);

      cell(container, 'F1', 'IND').click();
      expect(unavailable(cell(container, 'F2', 'IND'))).toBe(false);
    });

    it('makes the rest of a checkbox row unavailable once its match-max is used', () => {
      // A third column, so a row with a match-max of 2 can fill up
      const container = render(tabular({ rowMax: '2' }).replace(
        '</qti-simple-match-set>\n    </qti-match-interaction>',
        '<qti-simple-associable-choice identifier="UNK" match-max="0">Unknown</qti-simple-associable-choice>'
          + '</qti-simple-match-set>\n    </qti-match-interaction>'
      ));
      cell(container, 'F1', 'IND').click();
      cell(container, 'F1', 'NOT').click();
      expect(descriptionOf(container, cell(container, 'F1', 'UNK'))).toBe('Fever already has its maximum number of matches.');
    });

    it('makes cells match-group excludes unavailable', () => {
      const container = render(tabular({ rowGroups: { F1: 'IND' } }));
      expect(unavailable(cell(container, 'F1', 'IND'))).toBe(false);
      expect(descriptionOf(container, cell(container, 'F1', 'NOT'))).toBe('Fever can\'t be matched with Not indicated.');
    });
  });

  describe('interaction state', () => {
    it('natively disables every cell, and restores the limits when enabled', () => {
      const container = render(tabular({ colMax: '1' }));
      cell(container, 'F1', 'IND').click();

      itemState.setInteractionState('disabled');
      const inputs = Array.from(container.querySelectorAll<HTMLInputElement>('.cutie-match-table input'));
      expect(inputs.every((input) => input.disabled && !unavailable(input))).toBe(true);
      expect(container.querySelector('.cutie-match-interaction--disabled')).not.toBeNull();

      itemState.setInteractionState('enabled');
      expect(cell(container, 'F1', 'IND').disabled).toBe(false);
      expect(unavailable(cell(container, 'F2', 'IND'))).toBe(true);
      expect(container.querySelector('.cutie-match-interaction--disabled')).toBeNull();
    });
  });

  describe('read only', () => {
    it('keeps every cell enabled and focusable but aria-disabled, and refuses changes', () => {
      const container = render(tabular({ colMax: '1' }));
      cell(container, 'F1', 'IND').click();

      itemState.setInteractionState('readonly');
      const inputs = Array.from(container.querySelectorAll<HTMLInputElement>('.cutie-match-table input'));
      expect(inputs.every((input) => !input.disabled && input.getAttribute('aria-disabled') === 'true')).toBe(true);
      expect(container.querySelector('.cutie-match-interaction--readonly')).not.toBeNull();

      cell(container, 'F1', 'NOT').click();
      expect(cell(container, 'F1', 'IND').checked).toBe(true);
      expect(cell(container, 'F1', 'NOT').checked).toBe(false);

      itemState.setInteractionState('enabled');
      expect(cell(container, 'F1', 'IND').hasAttribute('aria-disabled')).toBe(false);
      expect(container.querySelector('.cutie-match-interaction--readonly')).toBeNull();
    });
  });

  describe('read only and blocked cells', () => {
    it('writes aria-disabled for read only and a blocker together, the reason only while editable', () => {
      const container = render(tabular({ colMax: '1' }));
      cell(container, 'F1', 'IND').click();
      // Blocked: the column is full
      expect(unavailable(cell(container, 'F2', 'IND'))).toBe(true);
      expect(descriptionOf(container, cell(container, 'F2', 'IND'))).not.toBe('');

      itemState.setInteractionState('readonly');
      expect(unavailable(cell(container, 'F2', 'IND'))).toBe(true);
      expect(unavailable(cell(container, 'F2', 'NOT'))).toBe(true);
      expect(descriptionOf(container, cell(container, 'F2', 'IND'))).toBe('');

      itemState.setInteractionState('enabled');
      expect(unavailable(cell(container, 'F2', 'IND'))).toBe(true);
      expect(descriptionOf(container, cell(container, 'F2', 'IND'))).not.toBe('');
      expect(unavailable(cell(container, 'F2', 'NOT'))).toBe(false);
    });
  });

  describe('scrolling', () => {
    // jsdom has no layout: the observer is stubbed and the table's width set by hand
    const observe = () => {
      let callback: () => void = () => {};
      vi.stubGlobal('ResizeObserver', class {
        constructor(cb: () => void) { callback = cb; }
        observe() {}
        disconnect() {}
      });
      return (scrollWidth: number) => {
        const scroller = document.querySelector<HTMLElement>('.cutie-match-table-scroll')!;
        Object.defineProperty(scroller, 'scrollWidth', { configurable: true, value: scrollWidth });
        Object.defineProperty(scroller, 'clientWidth', { configurable: true, value: 300 });
        callback();
        return scroller;
      };
    };

    it('makes an overflowing table a named region in the tab order', () => {
      const resize = observe();
      render(tabular());
      const scroller = resize(500);
      expect(scroller.getAttribute('tabindex')).toBe('0');
      expect(scroller.getAttribute('role')).toBe('region');
      expect(scroller.getAttribute('aria-labelledby')).toBe('t:prompt:R1');
    });

    it('leaves a table that fits out of the tab order', () => {
      const resize = observe();
      render(tabular());
      resize(500);
      const scroller = resize(300);
      expect(scroller.hasAttribute('tabindex')).toBe(false);
      expect(scroller.hasAttribute('role')).toBe(false);
    });
  });

  describe('evaluation', () => {
    const correctResponse = `
      <qti-correct-response><qti-value>F1 IND</qti-value><qti-value>F2 NOT</qti-value></qti-correct-response>`;
    const tdOf = (container: HTMLElement, sourceId: string, targetId: string) =>
      cell(container, sourceId, targetId).closest('td')!;
    const markIn = (container: HTMLElement, sourceId: string, targetId: string) =>
      tdOf(container, sourceId, targetId).querySelector('.cutie-answer-mark')?.textContent ?? '';

    it('marks each cell in the key, and gives every chosen or key cell its state', () => {
      const container = render(
        tabular(),
        `<qti-default-value><qti-value>F1 NOT</qti-value></qti-default-value>${correctResponse}`
      );
      expect(markIn(container, 'F1', 'IND')).toBe('Correct answer.');
      expect(markIn(container, 'F2', 'NOT')).toBe('Correct answer.');
      // Checked, outside the key: no words, and no description pointing at nothing
      expect(markIn(container, 'F1', 'NOT')).toBe('');
      expect(cell(container, 'F1', 'NOT').hasAttribute('aria-describedby')).toBe(false);
      expect(markIn(container, 'F3', 'IND')).toBe('');
      expect(tdOf(container, 'F1', 'IND').dataset.cutieAnswer).toBe('missed');
      expect(tdOf(container, 'F1', 'NOT').dataset.cutieAnswer).toBe('yours');
      expect(tdOf(container, 'F3', 'IND').dataset.cutieAnswer).toBeUndefined();
      expect(container.querySelector('.cutie-match-table--evaluated')).not.toBeNull();
    });

    it('keeps the mark out of the label: the input keeps its name, the mark is read and describes it', () => {
      const container = render(tabular(), correctResponse);
      const input = cell(container, 'F1', 'IND');
      expect(nameOf(container, input)).toBe('Fever Indicated');
      const mark = tdOf(container, 'F1', 'IND').querySelector('.cutie-answer-mark')!;
      expect(mark.closest('label')).toBeNull();
      expect(mark.hasAttribute('aria-hidden')).toBe(false);
      expect(input.getAttribute('aria-describedby')).toContain(mark.id);
    });

    it('gives each cell\'s mark its own id, whatever the identifiers', () => {
      // "A-B C" and "A B-C" would share an id built from the pair
      const container = render(
        tabular({ ids: ['A-B', 'A', 'F3'] })
          .replace('identifier="IND"', 'identifier="C"').replace('identifier="NOT"', 'identifier="B-C"'),
        '<qti-correct-response><qti-value>A-B C</qti-value><qti-value>A B-C</qti-value></qti-correct-response>'
      );
      const ids = Array.from(container.querySelectorAll('.cutie-answer-mark'), (mark) => mark.id);
      expect(new Set(ids).size).toBe(2);
    });

    it('marks the cells core credits and shows as missing', () => {
      // F1 and F2 go in either column, one each; the learner put F2 in IND
      const container = render(
        tabular()
          .replace('identifier="IND"', 'identifier="IND" data-cutie-key-match="F2" data-cutie-key-answer=""')
          .replace('identifier="NOT"', 'identifier="NOT" data-cutie-key-answer="F1"'),
        `<qti-default-value><qti-value>F2 IND</qti-value></qti-default-value>${correctResponse}`
      );
      expect(tdOf(container, 'F2', 'IND').dataset.cutieAnswer).toBe('yours-correct');
      expect(tdOf(container, 'F1', 'IND').dataset.cutieAnswer).toBeUndefined();
      expect(tdOf(container, 'F1', 'NOT').dataset.cutieAnswer).toBe('missed');
      expect(tdOf(container, 'F2', 'NOT').dataset.cutieAnswer).toBeUndefined();
    });

    it('draws nothing when no pair of the correct response can be read', () => {
      const container = render(tabular(), '<qti-correct-response><qti-value>F1</qti-value></qti-correct-response>');
      expect(container.querySelector('.cutie-answer-mark')).toBeNull();
      expect(container.querySelector('.cutie-match-table--evaluated')).toBeNull();
    });

    it('draws nothing without a correct response', () => {
      const container = render(tabular());
      expect(container.querySelector('.cutie-answer-mark')).toBeNull();
      expect(container.querySelector('.cutie-match-table--evaluated')).toBeNull();
    });
  });
});
