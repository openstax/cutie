/* spell-checker: ignore hottext */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type MountedItem, mountItem, type MountItemOptions } from './mountItem.js';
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

const CHOICE_XML = itemXml(
  '<qti-response-declaration identifier="R1" cardinality="multiple" base-type="identifier"/>',
  `<qti-choice-interaction response-identifier="R1" min-choices="2" max-choices="3">
    <qti-simple-choice identifier="A">A</qti-simple-choice>
    <qti-simple-choice identifier="B">B</qti-simple-choice>
    <qti-simple-choice identifier="C">C</qti-simple-choice>
  </qti-choice-interaction>`,
);

const INLINE_CHOICE_XML = itemXml(
  '<qti-response-declaration identifier="R1" cardinality="single" base-type="identifier"/>',
  `<p>Pick <qti-inline-choice-interaction response-identifier="R1" required="true">
    <qti-inline-choice identifier="X">X</qti-inline-choice>
    <qti-inline-choice identifier="Y">Y</qti-inline-choice>
  </qti-inline-choice-interaction></p>`,
);

const TEXT_ENTRY_XML = itemXml(
  '<qti-response-declaration identifier="R1" cardinality="single" base-type="string"/>',
  '<p>Answer: <qti-text-entry-interaction response-identifier="R1" pattern-mask="[0-9]+"/></p>',
);

const EXTENDED_TEXT_XML = itemXml(
  '<qti-response-declaration identifier="R1" cardinality="single" base-type="string"/>',
  '<qti-extended-text-interaction response-identifier="R1" min-strings="1" data-min-characters="10"/>',
);

const MATCH_XML = itemXml(
  '<qti-response-declaration identifier="R1" cardinality="multiple" base-type="directedPair"/>',
  `<qti-match-interaction response-identifier="R1" min-associations="2" max-associations="4">
    <qti-simple-match-set>
      <qti-simple-associable-choice identifier="S1" match-max="1">Source 1</qti-simple-associable-choice>
      <qti-simple-associable-choice identifier="S2" match-max="1">Source 2</qti-simple-associable-choice>
    </qti-simple-match-set>
    <qti-simple-match-set>
      <qti-simple-associable-choice identifier="T1" match-max="1">Target 1</qti-simple-associable-choice>
      <qti-simple-associable-choice identifier="T2" match-max="1">Target 2</qti-simple-associable-choice>
    </qti-simple-match-set>
  </qti-match-interaction>`,
);

const GAP_MATCH_XML = itemXml(
  '<qti-response-declaration identifier="R1" cardinality="multiple" base-type="directedPair"/>',
  `<qti-gap-match-interaction response-identifier="R1" min-associations="2" max-associations="0">
    <qti-gap-text identifier="C1" match-max="1">Choice 1</qti-gap-text>
    <qti-gap-text identifier="C2" match-max="1">Choice 2</qti-gap-text>
    <p>Fill <qti-gap identifier="G1"/> and <qti-gap identifier="G2"/></p>
  </qti-gap-match-interaction>`,
);

/** Every interaction type in one item, each with a default value */
const DEFAULTS_XML = itemXml(
  `<qti-response-declaration identifier="CH" cardinality="single" base-type="identifier">
    <qti-default-value><qti-value>A</qti-value></qti-default-value>
  </qti-response-declaration>
  <qti-response-declaration identifier="TE" cardinality="single" base-type="string">
    <qti-default-value><qti-value>hello</qti-value></qti-default-value>
  </qti-response-declaration>
  <qti-response-declaration identifier="MA" cardinality="multiple" base-type="directedPair">
    <qti-default-value><qti-value>S1 T1</qti-value></qti-default-value>
  </qti-response-declaration>
  <qti-response-declaration identifier="GM" cardinality="multiple" base-type="directedPair">
    <qti-default-value><qti-value>C1 G1</qti-value></qti-default-value>
  </qti-response-declaration>`,
  `<qti-choice-interaction response-identifier="CH" max-choices="1">
    <qti-simple-choice identifier="A">A</qti-simple-choice>
    <qti-simple-choice identifier="B">B</qti-simple-choice>
  </qti-choice-interaction>
  <p><qti-text-entry-interaction response-identifier="TE"/></p>
  <qti-match-interaction response-identifier="MA" max-associations="2">
    <qti-simple-match-set>
      <qti-simple-associable-choice identifier="S1" match-max="1">Source 1</qti-simple-associable-choice>
    </qti-simple-match-set>
    <qti-simple-match-set>
      <qti-simple-associable-choice identifier="T1" match-max="1">Target 1</qti-simple-associable-choice>
    </qti-simple-match-set>
  </qti-match-interaction>
  <qti-gap-match-interaction response-identifier="GM">
    <qti-gap-text identifier="C1" match-max="1">Choice 1</qti-gap-text>
    <p>Fill <qti-gap identifier="G1"/></p>
  </qti-gap-match-interaction>`,
);

function q<T extends HTMLElement = HTMLElement>(root: HTMLElement, selector: string): T {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error(`No element matches ${selector}`);
  return el;
}

function typeInto(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

function toggle(input: HTMLInputElement): void {
  input.checked = !input.checked;
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('mountItem onResponseChange', () => {
  let container: HTMLElement;
  let mounted: MountedItem | null;
  const onResponseChange = vi.fn();

  const mount = (xml: string): MountedItem => {
    mounted = mountItem(container, xml, { onResponseChange });
    return mounted;
  };

  /** No validation UI anywhere in the item */
  const expectNoValidationUi = () => {
    expect(container.querySelector('[aria-invalid="true"]')).toBeNull();
    expect(container.querySelector('.cutie-constraint-error')).toBeNull();
    expect(announce).not.toHaveBeenCalledWith(expect.anything(), expect.anything(), 'assertive');
  };

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    mounted = null;
    onResponseChange.mockClear();
    vi.mocked(announce).mockClear();
  });

  afterEach(() => {
    mounted?.unmount();
    container.remove();
  });

  describe('fires on learner edits with the current values', () => {
    it('choice interaction: reports each change, including an invalid partial selection', () => {
      mount(CHOICE_XML);
      const inputs = container.querySelectorAll<HTMLInputElement>('input');

      toggle(inputs[0]!);
      expect(onResponseChange).toHaveBeenLastCalledWith({ R1: { list: { identifier: ['A'] } } });

      toggle(inputs[1]!);
      expect(onResponseChange).toHaveBeenLastCalledWith({ R1: { list: { identifier: ['A', 'B'] } } });

      toggle(inputs[0]!);
      toggle(inputs[1]!);
      expect(onResponseChange).toHaveBeenLastCalledWith({ R1: { list: null } });
      expect(onResponseChange).toHaveBeenCalledTimes(4);
      expectNoValidationUi();
    });

    it('inline choice interaction: reports selection and clearing a required select', () => {
      mount(INLINE_CHOICE_XML);
      const select = q<HTMLSelectElement>(container, 'select');

      select.value = 'Y';
      select.dispatchEvent(new Event('change', { bubbles: true }));
      expect(onResponseChange).toHaveBeenLastCalledWith({ R1: { base: { identifier: 'Y' } } });

      select.value = '';
      select.dispatchEvent(new Event('change', { bubbles: true }));
      expect(onResponseChange).toHaveBeenLastCalledWith({ R1: { base: null } });
      expect(onResponseChange).toHaveBeenCalledTimes(2);
      expectNoValidationUi();
    });

    it('text entry interaction: reports every keystroke, even when the pattern-mask fails', () => {
      mount(TEXT_ENTRY_XML);
      const input = q<HTMLInputElement>(container, 'input');

      typeInto(input, 'a');
      typeInto(input, 'ab');
      typeInto(input, 'abc');

      expect(onResponseChange).toHaveBeenCalledTimes(3);
      expect(onResponseChange.mock.calls.map((c) => c[0])).toEqual([
        { R1: { base: { string: 'a' } } }, { R1: { base: { string: 'ab' } } }, { R1: { base: { string: 'abc' } } },
      ]);
      expectNoValidationUi();
    });

    it('extended text (plain) interaction: reports every keystroke, even when too short', () => {
      mount(EXTENDED_TEXT_XML);
      const textarea = q<HTMLTextAreaElement>(container, 'textarea');

      typeInto(textarea, 'h');
      typeInto(textarea, 'hi');
      expect(onResponseChange).toHaveBeenLastCalledWith({ R1: { base: { string: 'hi' } } });

      typeInto(textarea, '');
      expect(onResponseChange).toHaveBeenLastCalledWith({ R1: { base: null } });
      expect(onResponseChange).toHaveBeenCalledTimes(3);
      expectNoValidationUi();
    });

    it('match interaction: reports each association change, not selection-only clicks', () => {
      mount(MATCH_XML);
      const s1 = q(container, '.cutie-match-choice[data-identifier="S1"]');
      const t1Slot = q(container, '.cutie-match-slot[data-target-id="T1"]');

      s1.click(); // selection only
      expect(onResponseChange).not.toHaveBeenCalled();

      t1Slot.click(); // creates S1 T1
      expect(onResponseChange).toHaveBeenCalledTimes(1);
      expect(onResponseChange).toHaveBeenLastCalledWith({ R1: { list: { directedPair: [['S1', 'T1']] } } });

      // Remove via the slot's keyboard shortcut
      t1Slot.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
      expect(onResponseChange).toHaveBeenCalledTimes(2);
      expect(onResponseChange).toHaveBeenLastCalledWith({ R1: { list: null } });
      expectNoValidationUi();
    });

    it('match interaction: moving an association reports once with the final value', () => {
      mount(MATCH_XML);
      q(container, '.cutie-match-choice[data-identifier="S1"]').click();
      q(container, '.cutie-match-slot[data-target-id="T1"]').click();
      onResponseChange.mockClear();

      // Picking the placed source back up out of its slot is selection only
      q(container, '.cutie-match-slot[data-target-id="T1"]').click();
      expect(onResponseChange).not.toHaveBeenCalled();
      q(container, '.cutie-match-slot[data-target-id="T2"]').click(); // move to T2

      expect(onResponseChange).toHaveBeenCalledTimes(1);
      expect(onResponseChange).toHaveBeenLastCalledWith({ R1: { list: { directedPair: [['S1', 'T2']] } } });
    });

    it('gap match interaction: reports placing and removing a choice', () => {
      mount(GAP_MATCH_XML);
      const c1 = q(container, '.cutie-gap-text[data-identifier="C1"]');
      const g1 = q(container, '.cutie-gap[data-identifier="G1"]');
      const g2 = q(container, '.cutie-gap[data-identifier="G2"]');

      c1.click(); // selection only
      expect(onResponseChange).not.toHaveBeenCalled();

      g1.click(); // place C1 in G1
      expect(onResponseChange).toHaveBeenCalledTimes(1);
      expect(onResponseChange).toHaveBeenLastCalledWith({ R1: { list: { directedPair: [['C1', 'G1']] } } });

      g1.click(); // pick up from G1
      g2.click(); // move to G2
      expect(onResponseChange).toHaveBeenCalledTimes(2);
      expect(onResponseChange).toHaveBeenLastCalledWith({ R1: { list: { directedPair: [['C1', 'G2']] } } });

      g2.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
      expect(onResponseChange).toHaveBeenCalledTimes(3);
      expect(onResponseChange).toHaveBeenLastCalledWith({ R1: { list: null } });
      expectNoValidationUi();
    });

    it('reports the value of every interaction on each edit', () => {
      mount(DEFAULTS_XML);
      typeInto(q<HTMLInputElement>(container, 'input[type="text"]'), 'hello!');

      expect(onResponseChange).toHaveBeenCalledTimes(1);
      expect(onResponseChange).toHaveBeenLastCalledWith({
        CH: { base: { identifier: 'A' } },
        TE: { base: { string: 'hello!' } },
        MA: { list: { directedPair: [['S1', 'T1']] } },
        GM: { list: { directedPair: [['C1', 'G1']] } },
      });
    });
  });

  it('collectResponses has only the responses of the interactions rendered', () => {
    const declarations = ['A', 'B'].map((id) => `<qti-response-declaration identifier="${id}" cardinality="single" base-type="string"/>`).join('');
    const showing = (identifier: string) => itemXml(declarations, `<p><qti-text-entry-interaction response-identifier="${identifier}"/></p>`);

    const item = mount(showing('A'));
    expect(item.collectResponses()).toEqual({ A: { base: null } });
    item.update(showing('B'));
    expect(item.collectResponses()).toEqual({ B: { base: null } });
  });

  it('collectResponses sends a choice on a float response as text, for core to reject', () => {
    const xml = itemXml(
      '<qti-response-declaration identifier="R1" cardinality="single" base-type="float"/>',
      `<qti-choice-interaction response-identifier="R1" max-choices="1">
        <qti-simple-choice identifier="A">A</qti-simple-choice>
      </qti-choice-interaction>`,
    );
    const item = mount(xml);
    toggle(q<HTMLInputElement>(container, 'input'));
    expect(item.collectResponses()).toEqual({ R1: { base: { string: 'A' } } });
  });

  it('collectResponses still validates and shows errors on demand', () => {
    const item = mount(TEXT_ENTRY_XML);
    typeInto(q<HTMLInputElement>(container, 'input'), 'abc');
    expectNoValidationUi();

    expect(item.collectResponses()).toBeUndefined();
    expect(container.querySelector('[aria-invalid="true"]')).not.toBeNull();
  });

  describe('does not fire outside learner edits', () => {
    it('does not fire on mount, even when restoring default values', () => {
      mount(DEFAULTS_XML);
      expect(onResponseChange).not.toHaveBeenCalled();
    });

    it('does not fire on update()', () => {
      const item = mount(DEFAULTS_XML);
      item.update(DEFAULTS_XML);
      expect(onResponseChange).not.toHaveBeenCalled();
    });

    it('does not fire on setInteractionState()', () => {
      const item = mount(DEFAULTS_XML);
      item.setInteractionState('disabled');
      item.setInteractionState('enabled');
      expect(onResponseChange).not.toHaveBeenCalled();
    });

    it('does not fire on collectResponses()', () => {
      const item = mount(CHOICE_XML);
      item.collectResponses();
      expect(onResponseChange).not.toHaveBeenCalled();
    });
  });

  it('keeps firing after update() re-renders the item', () => {
    const item = mount(TEXT_ENTRY_XML);
    typeInto(q<HTMLInputElement>(container, 'input'), '1');
    expect(onResponseChange).toHaveBeenCalledTimes(1);

    item.update(TEXT_ENTRY_XML);
    expect(onResponseChange).toHaveBeenCalledTimes(1);

    typeInto(q<HTMLInputElement>(container, 'input'), '42');
    expect(onResponseChange).toHaveBeenCalledTimes(2);
    expect(onResponseChange).toHaveBeenLastCalledWith({ R1: { base: { string: '42' } } });
  });

  it('works without an onResponseChange option', () => {
    mounted = mountItem(container, TEXT_ENTRY_XML);
    expect(() => typeInto(q<HTMLInputElement>(container, 'input'), '1')).not.toThrow();
  });
});

describe('mountItem cleanup lifetimes', () => {
  const clicks = (spy: { mock: { calls: unknown[][] } }) =>
    spy.mock.calls.filter((call) => call[0] === 'click').length;

  it('tears down each render\'s document listeners on update() and unmount()', () => {
    const add = vi.spyOn(document, 'addEventListener');
    const remove = vi.spyOn(document, 'removeEventListener');
    const container = document.createElement('div');
    document.body.appendChild(container);

    const item = mountItem(container, MATCH_XML);
    for (let i = 0; i < 3; i++) item.update(MATCH_XML);

    // Only the current render's listener is still attached
    expect(clicks(add) - clicks(remove)).toBe(1);

    item.unmount();
    expect(clicks(add) - clicks(remove)).toBe(0);

    add.mockRestore();
    remove.mockRestore();
    container.remove();
  });

  it('shares the live regions between mounted items until the last unmounts', () => {
    const first = document.createElement('div');
    const second = document.createElement('div');
    document.body.append(first, second);

    const a = mountItem(first, MATCH_XML);
    const b = mountItem(second, MATCH_XML);
    const regions = Array.from(document.querySelectorAll('[aria-live]'));
    expect(regions).toHaveLength(2);

    a.unmount();
    expect(Array.from(document.querySelectorAll('[aria-live]'))).toEqual(regions);

    b.unmount();
    expect(document.querySelectorAll('[aria-live]')).toHaveLength(0);
    first.remove();
    second.remove();
  });

  it('drops announcements still queued when the last item unmounts', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const item = mountItem(container, MATCH_XML);
    const retry = MATCH_XML.replace('<qti-item-body>', '<qti-item-body data-cutie-evaluation="incorrect" data-cutie-retry-message="Try again">');

    item.update(retry); // queues the retry message's announcement
    item.unmount(); // before the queue flushes
    await Promise.resolve();

    expect(document.querySelectorAll('[aria-live]')).toHaveLength(0);
    container.remove();
  });

  it('leaves nothing behind when the first render throws', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    expect(() => mountItem(container, '<not-qti/>')).toThrow();
    expect(document.querySelectorAll('[aria-live]')).toHaveLength(0);

    // A later mount still owns, and removes, the regions
    const item = mountItem(container, MATCH_XML);
    item.unmount();
    expect(document.querySelectorAll('[aria-live]')).toHaveLength(0);
    container.remove();
  });

  it('drops an unmounted item\'s queued announcements while another item still holds the regions', async () => {
    const first = document.createElement('div');
    const second = document.createElement('div');
    document.body.append(first, second);
    const withRetry = (text: string) =>
      MATCH_XML.replace('<qti-item-body>', `<qti-item-body data-cutie-evaluation="incorrect" data-cutie-retry-message="${text}">`);

    const a = mountItem(first, MATCH_XML);
    const b = mountItem(second, MATCH_XML);

    a.update(withRetry('From A')); // queues A's announcement
    b.update(withRetry('From B')); // and B's
    a.unmount(); // before the queue flushes
    await Promise.resolve();

    const polite = q(document.body, '[aria-live="polite"]');
    expect(polite.textContent).toContain('From B');
    expect(polite.textContent).not.toContain('From A');

    b.unmount();
    first.remove();
    second.remove();
  });

  it('keeps the live regions across update() and removes them on unmount()', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    const item = mountItem(container, MATCH_XML);
    const regions = Array.from(document.querySelectorAll('[aria-live]'));
    expect(regions).toHaveLength(2);

    item.update(MATCH_XML);
    expect(Array.from(document.querySelectorAll('[aria-live]'))).toEqual(regions);

    item.unmount();
    expect(document.querySelectorAll('[aria-live]')).toHaveLength(0);
    container.remove();
  });
});

describe('mountItem interactionState', () => {
  let container: HTMLElement;
  let mounted: MountedItem | undefined;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    mounted?.unmount();
    mounted = undefined;
    container.remove();
  });

  /** Whether each control in the container is disabled, in document order */
  function disabledStates(): boolean[] {
    return Array.from(container.querySelectorAll<HTMLElement>('input, select, textarea, button, [aria-disabled]')).map(
      (el) => (el as HTMLInputElement).disabled === true || el.getAttribute('aria-disabled') === 'true'
    );
  }

  it('mounts with interactions disabled as setInteractionState leaves them', () => {
    const reference = mountItem(container, DEFAULTS_XML);
    reference.setInteractionState('disabled');
    const expected = disabledStates();
    reference.unmount();

    mounted = mountItem(container, DEFAULTS_XML, { interactionState: 'disabled' });

    expect(expected).toContain(true);
    expect(disabledStates()).toEqual(expected);
  });

  it('keeps interactions disabled across update()', () => {
    mounted = mountItem(container, DEFAULTS_XML, { interactionState: 'disabled' });
    const expected = disabledStates();

    mounted.update(DEFAULTS_XML);

    expect(disabledStates()).toEqual(expected);
  });

  it('keeps interactions read-only across update()', () => {
    mounted = mountItem(container, DEFAULTS_XML, { interactionState: 'readonly' });
    const expected = disabledStates();

    mounted.update(DEFAULTS_XML);

    expect(expected).toContain(true);
    expect(disabledStates()).toEqual(expected);
  });

  it('enables them with setInteractionState', () => {
    const reference = mountItem(container, DEFAULTS_XML);
    const expected = disabledStates();
    reference.unmount();

    mounted = mountItem(container, DEFAULTS_XML, { interactionState: 'disabled' });
    mounted.setInteractionState('enabled');

    expect(disabledStates()).toEqual(expected);
  });
});

describe('mountItem docked stimulus', () => {
  it('renders a stimulus cutie-core inlined into its dock as ordinary content', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    const item = mountItem(
      container,
      `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="item" title="Item">
  <qti-assessment-stimulus-ref identifier="Stimulus1" href="passages/night.xml"/>
  <qti-item-body>
    <div class="qti-shared-stimulus" data-stimulus-idref="Stimulus1">
      <div class="qti-shared-stimulus-wrapper"><p>It was a night.</p></div>
    </div>
  </qti-item-body>
</qti-assessment-item>`,
    );

    const dock = container.querySelector('[data-stimulus-idref="Stimulus1"]');
    expect(dock?.classList.contains('qti-shared-stimulus')).toBe(true);
    expect(dock?.querySelector('p')?.textContent).toBe('It was a night.');
    expect(container.textContent).not.toContain('Unsupported');

    item.unmount();
    container.remove();
  });
});

describe('mountItem inline interaction labels', () => {
  let container: HTMLElement;
  let mounted: MountedItem | undefined;

  const TEXT_ENTRY_DECLARATIONS = `
    <qti-response-declaration identifier="R1" cardinality="single" base-type="string"/>
    <qti-response-declaration identifier="R2" cardinality="single" base-type="string"/>`;

  const mountBody = (body: string): void => {
    mounted = mountItem(container, itemXml(TEXT_ENTRY_DECLARATIONS, body));
  };

  /** The text an interaction's aria-labelledby names (with "blank" where it sits) */
  function labelText(el: HTMLElement): string {
    return (el.getAttribute('aria-labelledby') ?? '')
      .split(' ')
      .filter((id) => id && id !== el.id)
      .map((id) => document.getElementById(id)!.textContent!.trim())
      .join(' ');
  }

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    mounted?.unmount();
    mounted = undefined;
    container.remove();
  });

  it('labels an interaction from the text of its block', () => {
    mountBody('<p>Answer: <qti-text-entry-interaction response-identifier="R1"/></p>');

    expect(labelText(q(container, 'input'))).toBe('Answer: blank');
    expect(document.head.textContent).toContain('.cutie-sr-only');
  });

  it('adds no screen-reader-only styles without inline interactions', () => {
    mountBody('<p>Just some text.</p>');

    expect(container.querySelectorAll('span[id]')).toHaveLength(0);
    expect(document.head.textContent).not.toContain('.cutie-sr-only');
  });

  it('labels drop-downs in a table by their row and column headers', () => {
    const row = (header: string, id: string) => `<tr>
      <th scope="row">${header}</th>
      <td>
        <qti-inline-choice-interaction response-identifier="${id}" required="true">
          <qti-inline-choice identifier="improved">Improved</qti-inline-choice>
          <qti-inline-choice identifier="declined">Declined</qti-inline-choice>
        </qti-inline-choice-interaction>
      </td>
    </tr>`;
    mountBody(`<table>
      <caption>Findings on admission and on day 3</caption>
      <thead><tr><th scope="col">Finding</th><th scope="col">Status</th></tr></thead>
      <tbody>${row('Temperature', 'R1')}${row('Respiratory rate', 'R2')}</tbody>
    </table>`);

    const [first, second] = Array.from(container.querySelectorAll('select'));
    expect(labelText(first!)).toBe('Temperature Status');
    expect(labelText(second!)).toBe('Respiratory rate Status');
    expect(first!.hasAttribute('aria-label')).toBe(false);
  });

  describe('interactions in the item body with no block parent', () => {
    it('labels an interaction from the text around it', () => {
      mountBody('Enter the dose <qti-text-entry-interaction response-identifier="R1"/> in mg.');

      expect(labelText(q(container, 'input'))).toBe('Enter the dose blank in mg.');
    });

    it('labels an interaction inside an inline element', () => {
      mountBody('<span>Dose <qti-text-entry-interaction response-identifier="R1"/></span>');

      expect(labelText(q(container, 'input'))).toBe('Dose blank');
    });

    it('labels each of several interactions and gives their positions', () => {
      mountBody(`First <qti-text-entry-interaction response-identifier="R1"/>
        then <qti-text-entry-interaction response-identifier="R2"/>`);

      const [first, second] = Array.from(container.querySelectorAll('input'));
      expect(labelText(first!)).toBe('First blank then');
      expect(labelText(second!)).toBe('then blank');
      expect(document.getElementById(first!.getAttribute('aria-describedby')!)!.textContent).toBe('Blank 1 of 2.');
      expect(document.getElementById(second!.getAttribute('aria-describedby')!)!.textContent).toBe('Blank 2 of 2.');
    });

    it('falls back to "blank" with no text around it', () => {
      mountBody('<qti-text-entry-interaction response-identifier="R1"/>');

      const input = q(container, 'input');
      expect(input.hasAttribute('aria-labelledby')).toBe(false);
      expect(input.getAttribute('aria-label')).toBe('Blank');
    });
  });
});

describe('mountItem generated ids and names', () => {
  const SINGLE_CHOICE_XML = itemXml(
    '<qti-response-declaration identifier="R1" cardinality="single" base-type="identifier"/>',
    `<qti-choice-interaction response-identifier="R1" max-choices="1">
      <qti-prompt>Pick one</qti-prompt>
      <qti-simple-choice identifier="A">A</qti-simple-choice>
      <qti-simple-choice identifier="B">B</qti-simple-choice>
    </qti-choice-interaction>`,
  );

  const TABULAR_MATCH_XML = itemXml(
    '<qti-response-declaration identifier="R1" cardinality="multiple" base-type="directedPair"/>',
    `<qti-match-interaction response-identifier="R1" class="qti-match-tabular" max-associations="2">
      <qti-prompt>Match them</qti-prompt>
      <qti-simple-match-set>
        <qti-simple-associable-choice identifier="S1" match-max="1">Source 1</qti-simple-associable-choice>
      </qti-simple-match-set>
      <qti-simple-match-set>
        <qti-simple-associable-choice identifier="T1" match-max="1">Target 1</qti-simple-associable-choice>
        <qti-simple-associable-choice identifier="T2" match-max="1">Target 2</qti-simple-associable-choice>
      </qti-simple-match-set>
    </qti-match-interaction>`,
  );

  const HOTTEXT_XML = itemXml(
    '<qti-response-declaration identifier="R1" cardinality="multiple" base-type="identifier"/>',
    `<qti-hottext-interaction response-identifier="R1" max-choices="2" min-choices="1">
      <qti-prompt>Select two</qti-prompt>
      <p><qti-hottext identifier="H1">first</qti-hottext> and <qti-hottext identifier="H2">second</qti-hottext>.</p>
    </qti-hottext-interaction>`,
  );

  /** Several inline interactions in one paragraph: the context labels' orphan-span path */
  const INLINE_SENTENCE_XML = itemXml(
    `<qti-response-declaration identifier="R1" cardinality="single" base-type="string"/>
    <qti-response-declaration identifier="R2" cardinality="single" base-type="string"/>
    <qti-response-declaration identifier="R3" cardinality="single" base-type="identifier"/>`,
    `<p>First <qti-text-entry-interaction response-identifier="R1"/>, then
      <qti-text-entry-interaction response-identifier="R2"/><qti-inline-choice-interaction response-identifier="R3">
        <qti-inline-choice identifier="X">X</qti-inline-choice>
      </qti-inline-choice-interaction> and done.</p>`,
  );

  const TABS_XML = itemXml(
    '',
    `<div class="cutie-tab-container">
      <section><h3>One</h3><p>First panel</p></section>
      <section><h3>Two</h3><p>Second panel</p></section>
    </div>`,
  );

  /** A finished attempt with correct-response marks on every kind of interaction */
  const FINISHED_XML = itemXml(
    `<qti-response-declaration identifier="C" cardinality="multiple" base-type="identifier">
      <qti-default-value><qti-value>A</qti-value></qti-default-value>
      <qti-correct-response><qti-value>B</qti-value></qti-correct-response>
    </qti-response-declaration>
    <qti-response-declaration identifier="T" cardinality="single" base-type="string">
      <qti-default-value><qti-value>carbon</qti-value></qti-default-value>
      <qti-correct-response><qti-value>hydrogen</qti-value></qti-correct-response>
    </qti-response-declaration>
    <qti-response-declaration identifier="D" cardinality="single" base-type="identifier">
      <qti-default-value><qti-value>LYON</qti-value></qti-default-value>
      <qti-correct-response><qti-value>PARIS</qti-value></qti-correct-response>
    </qti-response-declaration>
    <qti-response-declaration identifier="G" cardinality="multiple" base-type="directedPair">
      <qti-default-value><qti-value>W1 G1</qti-value></qti-default-value>
      <qti-correct-response><qti-value>W2 G1</qti-value></qti-correct-response>
    </qti-response-declaration>
    <qti-response-declaration identifier="H" cardinality="multiple" base-type="identifier">
      <qti-default-value><qti-value>H1</qti-value></qti-default-value>
      <qti-correct-response><qti-value>H2</qti-value></qti-correct-response>
    </qti-response-declaration>
    <qti-response-declaration identifier="M" cardinality="multiple" base-type="directedPair">
      <qti-default-value><qti-value>S1 T1</qti-value></qti-default-value>
      <qti-correct-response><qti-value>S1 T2</qti-value></qti-correct-response>
    </qti-response-declaration>
    <qti-response-declaration identifier="N" cardinality="multiple" base-type="directedPair">
      <qti-correct-response><qti-value>S1 T1</qti-value></qti-correct-response>
    </qti-response-declaration>`,
    `<qti-choice-interaction response-identifier="C" max-choices="2" min-choices="1">
      <qti-simple-choice identifier="A">Alpha</qti-simple-choice>
      <qti-simple-choice identifier="B">Beta</qti-simple-choice>
    </qti-choice-interaction>
    <p>Water is <qti-text-entry-interaction response-identifier="T" pattern-mask=".+"/>. France's capital is
      <qti-inline-choice-interaction response-identifier="D" required="true"><qti-inline-choice identifier="LYON">Lyon</qti-inline-choice><qti-inline-choice identifier="PARIS">Paris</qti-inline-choice></qti-inline-choice-interaction>.</p>
    <qti-gap-match-interaction response-identifier="G" min-associations="1">
      <qti-gap-text identifier="W1" match-max="1">one</qti-gap-text>
      <qti-gap-text identifier="W2" match-max="1">two</qti-gap-text>
      <p>Fill <qti-gap identifier="G1"/>.</p>
    </qti-gap-match-interaction>
    <qti-hottext-interaction response-identifier="H" max-choices="2" min-choices="1">
      <p><qti-hottext identifier="H1">first</qti-hottext> and <qti-hottext identifier="H2">second</qti-hottext>.</p>
    </qti-hottext-interaction>
    <qti-match-interaction response-identifier="M" class="qti-match-tabular" max-associations="1">
      <qti-simple-match-set><qti-simple-associable-choice identifier="S1" match-max="1">Source</qti-simple-associable-choice></qti-simple-match-set>
      <qti-simple-match-set>
        <qti-simple-associable-choice identifier="T1" match-max="1">One</qti-simple-associable-choice>
        <qti-simple-associable-choice identifier="T2" match-max="1">Two</qti-simple-associable-choice>
      </qti-simple-match-set>
    </qti-match-interaction>
    <qti-match-interaction response-identifier="N" max-associations="1">
      <qti-simple-match-set><qti-simple-associable-choice identifier="S1" match-max="1">Source</qti-simple-associable-choice></qti-simple-match-set>
      <qti-simple-match-set><qti-simple-associable-choice identifier="T1" match-max="1">Target</qti-simple-associable-choice></qti-simple-match-set>
    </qti-match-interaction>`,
  );

  /** Interactions A (choice B-C) and A-B (choice C), whose parts joined with "-" are the same */
  const HYPHENATED_XML = itemXml(
    `<qti-response-declaration identifier="A" cardinality="single" base-type="identifier"/>
    <qti-response-declaration identifier="A-B" cardinality="single" base-type="identifier"/>`,
    `<qti-choice-interaction response-identifier="A" max-choices="1">
      <qti-simple-choice identifier="B-C">x</qti-simple-choice>
    </qti-choice-interaction>
    <qti-choice-interaction response-identifier="A-B" max-choices="1">
      <qti-simple-choice identifier="C">y</qti-simple-choice>
    </qti-choice-interaction>`,
  );

  const FIXTURES: Array<[string, string, MountItemOptions?]> = [
    ['single choice', SINGLE_CHOICE_XML],
    ['multiple choice', CHOICE_XML],
    ['inline choice', INLINE_CHOICE_XML],
    ['text entry', TEXT_ENTRY_XML],
    ['extended text', EXTENDED_TEXT_XML],
    ['match (columns)', MATCH_XML],
    ['match (tabular)', TABULAR_MATCH_XML],
    ['gap match', GAP_MATCH_XML],
    ['hottext', HOTTEXT_XML],
    ['several inline interactions in one paragraph', INLINE_SENTENCE_XML],
    ['tab container', TABS_XML],
    ['finished attempt with correct-response marks', FINISHED_XML, { interactionState: 'readonly' }],
  ];

  /** Attributes that point at ids */
  const IDREF_ATTRIBUTES = ['aria-labelledby', 'aria-describedby', 'aria-controls', 'for'];

  const containers: HTMLElement[] = [];
  const items: MountedItem[] = [];

  function mountIn(xml: string, options?: MountItemOptions): [HTMLElement, MountedItem] {
    const container = document.createElement('div');
    document.body.appendChild(container);
    containers.push(container);
    const item = mountItem(container, xml, options);
    items.push(item);
    return [container, item];
  }

  afterEach(() => {
    items.splice(0).forEach((item) => item.unmount());
    containers.splice(0).forEach((container) => container.remove());
  });

  function duplicateIds(): string[] {
    const counts = new Map<string, number>();
    for (const el of Array.from(document.querySelectorAll('[id]'))) counts.set(el.id, (counts.get(el.id) ?? 0) + 1);
    return [...counts].filter(([, count]) => count > 1).map(([id]) => id);
  }

  /** Every IDREF in the container that doesn't name an element inside it */
  function unresolvedReferences(container: HTMLElement): string[] {
    const unresolved: string[] = [];
    for (const attribute of IDREF_ATTRIBUTES) {
      for (const el of Array.from(container.querySelectorAll(`[${attribute}]`))) {
        for (const id of el.getAttribute(attribute)!.split(/\s+/).filter(Boolean)) {
          if (!container.querySelector(`[id="${id}"]`)) unresolved.push(`${attribute}=${id}`);
        }
      }
    }
    return unresolved;
  }

  const namesIn = (container: HTMLElement): Set<string> =>
    new Set(Array.from(container.querySelectorAll<HTMLInputElement>('input[name]')).map((input) => input.name));

  describe('two items with the same identifiers mounted side by side', () => {
    it.each(FIXTURES)('%s: no id repeats, and every reference resolves in its own item', (_, xml, options) => {
      const [first] = mountIn(xml, options);
      const [second] = mountIn(xml, options);

      expect(first.querySelector('[id]')).not.toBeNull();
      expect(duplicateIds()).toEqual([]);
      expect(unresolvedReferences(first)).toEqual([]);
      expect(unresolvedReferences(second)).toEqual([]);
      const firstNames = namesIn(first);
      expect([...namesIn(second)].filter((name) => firstNames.has(name))).toEqual([]);
    });

    it('keeps each item\'s radio group to itself', () => {
      const [first, firstItem] = mountIn(SINGLE_CHOICE_XML);
      const [second] = mountIn(SINGLE_CHOICE_XML);

      q<HTMLInputElement>(first, 'input[value="A"]').click();
      const before = firstItem.collectResponses();
      q<HTMLInputElement>(second, 'input[value="B"]').click();

      expect(q<HTMLInputElement>(first, 'input[value="A"]').checked).toBe(true);
      expect(firstItem.collectResponses()).toEqual(before);
      expect(before).toEqual({ R1: { base: { identifier: 'A' } } });
    });
  });

  it('gives no two interactions in one item the same id, whatever their identifiers hold', () => {
    const [container] = mountIn(HYPHENATED_XML);
    expect(container.querySelectorAll('input')).toHaveLength(2);
    expect(duplicateIds()).toEqual([]);
    expect(new Set(Array.from(container.querySelectorAll('input')).map((input) => input.name)).size).toBe(2);
  });

  it('labels several inline interactions in one paragraph', () => {
    const [container] = mountIn(INLINE_SENTENCE_XML);
    for (const control of Array.from(container.querySelectorAll('input, select'))) {
      expect(control.getAttribute('aria-labelledby')).toBeTruthy();
    }
    expect(unresolvedReferences(container)).toEqual([]);
  });

  it('keeps identifier-built ids across update()', () => {
    const [container, item] = mountIn(SINGLE_CHOICE_XML);
    const idsOf = () => Array.from(container.querySelectorAll('input')).map((input) => [input.id, input.name]);
    const before = idsOf();
    item.update(SINGLE_CHOICE_XML);
    expect(idsOf()).toEqual(before);
  });
});
