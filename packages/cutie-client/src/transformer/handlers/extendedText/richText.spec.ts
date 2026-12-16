import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ItemStateImpl } from '../../../state/itemState.js';
import { plainResponses } from '../../../testing/plainValues.js';
import { createIdScope } from '../../idScope.js';
import { registry } from '../../registry.js';
import type { StyleManager, TransformContext } from '../../types.js';

// Mock Quill with a minimal functional mock
interface MockQuillInstance {
  root: HTMLDivElement;
  clipboard: { dangerouslyPasteHTML: ReturnType<typeof vi.fn> };
  on: ReturnType<typeof vi.fn>;
  enable: ReturnType<typeof vi.fn>;
  textChangeCallbacks: (() => void)[];
}

let mockQuillInstance: MockQuillInstance;

function createMockQuillInstance(container: HTMLElement): MockQuillInstance {
  const root = document.createElement('div');
  root.className = 'ql-editor';
  root.setAttribute('contenteditable', 'true');
  root.innerHTML = '<p><br></p>';
  container.appendChild(root);

  const instance: MockQuillInstance = {
    root,
    clipboard: {
      dangerouslyPasteHTML: vi.fn(),
    },
    on: vi.fn(),
    enable: vi.fn(),
    textChangeCallbacks: [],
  };

  // Wire up implementations that reference the instance
  instance.clipboard.dangerouslyPasteHTML.mockImplementation((html: string) => {
    root.innerHTML = html;
  });
  instance.on.mockImplementation((event: string, callback: () => void) => {
    if (event === 'text-change') {
      instance.textChangeCallbacks.push(callback);
    }
  });

  return instance;
}

vi.mock('./quillLoader.js', () => ({
  loadQuill: () => Promise.resolve({
    Quill: class MockQuill {
      constructor(container: HTMLElement) {
        mockQuillInstance = createMockQuillInstance(container);
        return mockQuillInstance;
      }
    },
    snowCss: '.ql-snow {}',
  }),
}));

// Side-effect import to register the handler
import './richText.js';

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
  styleManager?: StyleManager,
): DocumentFragment {
  const interaction = doc.querySelector('qti-extended-text-interaction')!;

  const context: TransformContext = {
    ids: createIdScope('t'),
    itemState,
    styleManager,
    transformChildren: (el: Element) => {
      const frag = document.createDocumentFragment();
      for (const child of Array.from(el.childNodes)) {
        frag.appendChild(child.cloneNode(true));
      }
      return frag;
    },
  };

  const handler = registry.getAll().find((r) => r.handler.canHandle(interaction));
  return handler!.handler.transform(interaction, context);
}

/** Simulate a text-change event from Quill */
function simulateTextChange(): void {
  for (const cb of mockQuillInstance.textChangeCallbacks) {
    cb();
  }
}

/** Wait for async Quill loading to settle */
async function waitForQuill(): Promise<void> {
  await vi.waitFor(() => {}, { timeout: 50 });
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('richTextInteraction', () => {
  let itemState: ItemStateImpl;

  beforeEach(() => {
    itemState = new ItemStateImpl();
  });

  describe('canHandle', () => {
    it('handles when format="xhtml"', () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml">
        </qti-extended-text-interaction>
      `);

      const interaction = doc.querySelector('qti-extended-text-interaction')!;
      const handler = registry.getAll().find((r) => r.name === 'rich-text-interaction');
      expect(handler!.handler.canHandle(interaction)).toBe(true);
    });

    it('does not handle when format is absent', () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1">
        </qti-extended-text-interaction>
      `);

      const interaction = doc.querySelector('qti-extended-text-interaction')!;
      const handler = registry.getAll().find((r) => r.name === 'rich-text-interaction');
      expect(handler!.handler.canHandle(interaction)).toBe(false);
    });

    it('does not handle when format="plain"', () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="plain">
        </qti-extended-text-interaction>
      `);

      const interaction = doc.querySelector('qti-extended-text-interaction')!;
      const handler = registry.getAll().find((r) => r.name === 'rich-text-interaction');
      expect(handler!.handler.canHandle(interaction)).toBe(false);
    });
  });

  describe('missing response-identifier', () => {
    it('renders error element when response-identifier is absent', () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction format="xhtml">
        </qti-extended-text-interaction>
      `);

      const interaction = doc.querySelector('qti-extended-text-interaction')!;
      const handler = registry.getAll().find((r) => r.name === 'rich-text-interaction');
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
      };

      const fragment = handler!.handler.transform(interaction, context);
      const container = document.createElement('div');
      container.appendChild(fragment);

      expect(container.querySelector('.cutie-error-display')).not.toBeNull();
    });
  });

  describe('prompt rendering', () => {
    it('renders prompt div with correct id', () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml">
          <qti-prompt>Write a rich text answer</qti-prompt>
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const promptDiv = container.querySelector('.cutie-prompt')!;
      expect(promptDiv).not.toBeNull();
      expect(promptDiv.id).toBe('t:prompt:R1');
      expect(promptDiv.textContent).toContain('Write a rich text answer');
    });

    it('sets aria-labelledby on Quill editor root', async () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml">
          <qti-prompt>Write a rich text answer</qti-prompt>
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      await waitForQuill();

      expect(mockQuillInstance.root.getAttribute('aria-labelledby')).toBe('t:prompt:R1');
    });

    it('sets aria-label fallback when no prompt is present', async () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml">
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      await waitForQuill();

      expect(mockQuillInstance.root.getAttribute('aria-label')).toBe('Rich text response input');
    });
  });

  describe('constraint text', () => {
    it('does not render constraint text when min-strings is absent', async () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml">
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      await waitForQuill();

      expect(container.querySelector('.cutie-constraint-text')).toBeNull();
    });

    it('renders constraint text when min-strings="1"', async () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml" min-strings="1">
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      await waitForQuill();

      const constraintEl = container.querySelector('.cutie-constraint-text');
      expect(constraintEl).not.toBeNull();
      expect(constraintEl!.textContent).toBe('Enter a response.');
    });

    it('sets aria-describedby on Quill root linking to constraint', async () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml" min-strings="1">
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      await waitForQuill();

      const constraintEl = container.querySelector('.cutie-constraint-text')!;
      expect(mockQuillInstance.root.getAttribute('aria-describedby')).toContain(constraintEl.id);
    });
  });

  describe('empty detection', () => {
    it('treats empty initial state as empty', () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml">
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      // currentHtml starts as empty string, so response should be null
      const result = itemState.collectAll();
      expect(plainResponses(result.responses)).toEqual({ R1: null });
    });

    it('returns HTML string for non-empty content', async () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml">
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      await waitForQuill();

      // Simulate text-change event
      mockQuillInstance.root.innerHTML = '<p>Hello world</p>';
      simulateTextChange();

      const result = itemState.collectAll();
      expect(plainResponses(result.responses)).toEqual({ R1: '<p>Hello world</p>' });
    });
  });

  describe('response shape', () => {
    const render = async (cardinality: string, defaultValue = '') => {
      const doc = createQtiDocument(`
        <qti-response-declaration identifier="R1" cardinality="${cardinality}" base-type="string">
          ${defaultValue}
        </qti-response-declaration>
        <qti-extended-text-interaction response-identifier="R1" format="xhtml"></qti-extended-text-interaction>
      `);
      document.createElement('div').appendChild(transformInteraction(doc, itemState));
      await waitForQuill();
    };

    it.each([
      ['single', '<p>Hello</p>'],
      ['multiple', ['<p>Hello</p>']],
      ['ordered', ['<p>Hello</p>']],
    ])('submits the text in the shape of a %s response', async (cardinality, expected) => {
      await render(cardinality);
      expect(plainResponses(itemState.collectAll().responses)).toEqual({ R1: null });
      mockQuillInstance.root.innerHTML = '<p>Hello</p>';
      simulateTextChange();
      expect(plainResponses(itemState.collectAll().responses)).toEqual({ R1: expected });
    });

    it.each(['multiple', 'ordered'])('restores the default of a %s response into the editor', async (cardinality) => {
      await render(cardinality, '<qti-default-value><qti-value>&lt;p&gt;Hello&lt;/p&gt;</qti-value></qti-default-value>');
      expect(mockQuillInstance.clipboard.dangerouslyPasteHTML).toHaveBeenCalledWith('<p>Hello</p>');
    });
  });

  describe('default value', () => {
    it('loads default value via dangerouslyPasteHTML', async () => {
      const doc = createQtiDocument(`
        <qti-response-declaration identifier="R1" cardinality="single" base-type="string">
          <qti-default-value>
            <qti-value>&lt;p&gt;Pre-filled content&lt;/p&gt;</qti-value>
          </qti-default-value>
        </qti-response-declaration>
        <qti-extended-text-interaction response-identifier="R1" format="xhtml">
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      await waitForQuill();

      expect(mockQuillInstance.clipboard.dangerouslyPasteHTML).toHaveBeenCalledWith(
        '<p>Pre-filled content</p>'
      );
    });
  });

  describe('disabled state', () => {
    it('disables Quill when interactions are disabled', async () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml">
        </qti-extended-text-interaction>
      `);

      itemState.setInteractionState('disabled');
      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      await waitForQuill();

      expect(mockQuillInstance.enable).toHaveBeenCalledWith(false);
      expect(container.querySelector('.cutie-rich-text-disabled')).not.toBeNull();
    });

    it('toggles disabled state via observer', async () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml">
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      await waitForQuill();

      // Initially enabled
      expect(mockQuillInstance.enable).toHaveBeenCalledWith(true);

      // Disable
      itemState.setInteractionState('disabled');
      expect(mockQuillInstance.enable).toHaveBeenCalledWith(false);
      expect(container.querySelector('.cutie-rich-text-disabled')).not.toBeNull();

      // Re-enable
      itemState.setInteractionState('enabled');
      expect(mockQuillInstance.enable).toHaveBeenCalledWith(true);
      expect(container.querySelector('.cutie-rich-text-disabled')).toBeNull();
    });
  });

  describe('read-only response', () => {
    it('shows the sanitized response without waiting for Quill', () => {
      const doc = createQtiDocument(`
        <qti-response-declaration identifier="R1" cardinality="single" base-type="string">
          <qti-default-value>
            <qti-value>&lt;p&gt;An &lt;strong&gt;answer&lt;/strong&gt;&lt;img src=x onerror="alert(1)"&gt;&lt;/p&gt;&lt;script&gt;alert(1)&lt;/script&gt;</qti-value>
          </qti-default-value>
        </qti-response-declaration>
        <qti-extended-text-interaction response-identifier="R1" format="xhtml">
        </qti-extended-text-interaction>
      `);

      itemState.setInteractionState('readonly');
      const container = document.createElement('div');
      container.appendChild(transformInteraction(doc, itemState));

      const view = container.querySelector('.cutie-read-only-response')!;
      expect(view.querySelector('strong')!.textContent).toBe('answer');
      expect(view.querySelector('script')).toBeNull();
      expect(view.querySelector('img')!.hasAttribute('onerror')).toBe(false);
    });

    it('shows the response as edited before interactions are read-only', async () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml">
        </qti-extended-text-interaction>
      `);

      const container = document.createElement('div');
      container.appendChild(transformInteraction(doc, itemState));
      await waitForQuill();

      mockQuillInstance.root.innerHTML = '<p>Edited</p>';
      mockQuillInstance.textChangeCallbacks.forEach((callback) => callback());
      itemState.setInteractionState('readonly');

      expect(container.querySelector('.cutie-read-only-response')!.innerHTML).toBe('<p>Edited</p>');
    });

    it('keeps the limit in a preview once Quill loads', async () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml" data-max-characters="2000" class="qti-counter-up">
        </qti-extended-text-interaction>
      `);
      doc.querySelector('qti-item-body')!.setAttribute('data-cutie-preview', 'true');

      itemState.setInteractionState('readonly');
      const container = document.createElement('div');
      container.appendChild(transformInteraction(doc, itemState));
      await waitForQuill();

      expect(container.querySelector('.cutie-character-counter')!.textContent).toBe('2000 character limit');
    });

    it('notes that there is no response for markup with no text', () => {
      const doc = createQtiDocument(`
        <qti-response-declaration identifier="R1" cardinality="single" base-type="string">
          <qti-default-value><qti-value>&lt;p&gt;&lt;br&gt;&lt;/p&gt;</qti-value></qti-default-value>
        </qti-response-declaration>
        <qti-extended-text-interaction response-identifier="R1" format="xhtml">
        </qti-extended-text-interaction>
      `);

      itemState.setInteractionState('readonly');
      const container = document.createElement('div');
      container.appendChild(transformInteraction(doc, itemState));

      expect(container.querySelector('.cutie-read-only-response')!.textContent).toBe('No response.');
    });
  });

  describe('height-lines class forwarding', () => {
    it('forwards qti-height-lines-3 class to container', () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml" class="qti-height-lines-3">
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const interactionDiv = container.querySelector('.cutie-rich-text-interaction')!;
      expect(interactionDiv.classList.contains('qti-height-lines-3')).toBe(true);
    });
  });

  describe('accessor validation', () => {
    it('returns valid:true when min-strings is absent', () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml">
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const result = itemState.collectAll();
      expect(result.valid).toBe(true);
      expect(plainResponses(result.responses)).toEqual({ R1: null });
    });

    it('returns valid:false when min-strings constraint is not met', () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml" min-strings="1">
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);

      const result = itemState.collectAll();
      expect(result.valid).toBe(false);
      expect(result.invalidCount).toBe(1);
    });

    it('sets error class on constraint text when invalid', async () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml" min-strings="1">
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      await waitForQuill();

      itemState.collectAll();

      const constraintEl = container.querySelector('.cutie-constraint-text')!;
      expect(constraintEl.classList.contains('cutie-constraint-error')).toBe(true);
    });

    it('clears error state when response becomes valid', async () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml" min-strings="1">
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      await waitForQuill();

      // First: invalid (empty)
      itemState.collectAll();
      expect(mockQuillInstance.root.getAttribute('aria-invalid')).toBe('true');

      // Simulate typing
      mockQuillInstance.root.innerHTML = '<p>Some response</p>';
      simulateTextChange();

      // Second: valid (has content)
      const result = itemState.collectAll();
      expect(result.valid).toBe(true);
      expect(mockQuillInstance.root.hasAttribute('aria-invalid')).toBe(false);
    });
  });

  describe('clearing errors on text-change', () => {
    it('clears error when min-strings violation is resolved by typing', async () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml" min-strings="1">
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      await waitForQuill();

      // Trigger validation error
      itemState.collectAll();
      expect(mockQuillInstance.root.getAttribute('aria-invalid')).toBe('true');
      const constraintEl = container.querySelector('.cutie-constraint-text')!;
      expect(constraintEl.classList.contains('cutie-constraint-error')).toBe(true);

      // User types valid content — error clears
      mockQuillInstance.root.innerHTML = '<p>hello</p>';
      simulateTextChange();
      expect(mockQuillInstance.root.hasAttribute('aria-invalid')).toBe(false);
      expect(constraintEl.classList.contains('cutie-constraint-error')).toBe(false);
    });

    it('keeps error when min-strings violation is not resolved', async () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml" min-strings="1">
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      await waitForQuill();

      // Trigger validation error
      itemState.collectAll();
      expect(mockQuillInstance.root.getAttribute('aria-invalid')).toBe('true');

      // Still empty content — error persists
      mockQuillInstance.root.innerHTML = '<p><br></p>';
      simulateTextChange();
      expect(mockQuillInstance.root.getAttribute('aria-invalid')).toBe('true');
    });

    it('keeps error when max-characters violation is not resolved', async () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml"
          data-max-characters="5">
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      await waitForQuill();

      mockQuillInstance.root.innerHTML = '<p>Way too long text</p>';
      simulateTextChange();

      // Trigger validation error
      itemState.collectAll();
      expect(mockQuillInstance.root.getAttribute('aria-invalid')).toBe('true');

      // Still over limit — error persists
      mockQuillInstance.root.innerHTML = '<p>Still long</p>';
      simulateTextChange();
      expect(mockQuillInstance.root.getAttribute('aria-invalid')).toBe('true');

      // Now under limit — error clears
      mockQuillInstance.root.innerHTML = '<p>Ok</p>';
      simulateTextChange();
      expect(mockQuillInstance.root.hasAttribute('aria-invalid')).toBe(false);
    });

    it('keeps error when min-characters violation is not resolved', async () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml"
          data-min-characters="10">
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      await waitForQuill();

      mockQuillInstance.root.innerHTML = '<p>Hi</p>';
      simulateTextChange();

      // Trigger validation error
      itemState.collectAll();
      expect(mockQuillInstance.root.getAttribute('aria-invalid')).toBe('true');

      // Still under minimum — error persists
      mockQuillInstance.root.innerHTML = '<p>Hey</p>';
      simulateTextChange();
      expect(mockQuillInstance.root.getAttribute('aria-invalid')).toBe('true');

      // Now meets minimum — error clears
      mockQuillInstance.root.innerHTML = '<p>Hello world!</p>';
      simulateTextChange();
      expect(mockQuillInstance.root.hasAttribute('aria-invalid')).toBe(false);
    });
  });

  describe('data-min-characters', () => {
    it('returns valid:false when Quill content is non-empty but under limit', async () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml"
          data-min-characters="20">
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      await waitForQuill();

      mockQuillInstance.root.innerHTML = '<p>Short</p>';
      simulateTextChange();

      const result = itemState.collectAll();
      expect(result.valid).toBe(false);
    });

    it('sets constraint error text when under limit', async () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml"
          data-min-characters="20">
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      await waitForQuill();

      mockQuillInstance.root.innerHTML = '<p>Short</p>';
      simulateTextChange();

      itemState.collectAll();

      expect(mockQuillInstance.root.getAttribute('aria-invalid')).toBe('true');
      const constraintEl = container.querySelector('.cutie-constraint-text')!;
      expect(constraintEl.classList.contains('cutie-constraint-error')).toBe(true);
      expect(constraintEl.textContent).toBe('Write at least 20 characters');
    });

    it('returns valid:true when content meets minimum', async () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml"
          data-min-characters="5">
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      await waitForQuill();

      mockQuillInstance.root.innerHTML = '<p>Hello world</p>';
      simulateTextChange();

      const result = itemState.collectAll();
      expect(result.valid).toBe(true);
    });
  });

  describe('character counter', () => {
    it('does not render counter when expected-length is absent', async () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml" class="qti-counter-up">
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      await waitForQuill();

      expect(container.querySelector('.cutie-character-counter')).toBeNull();
    });

    it('does not render counter when no counter class', async () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml" expected-length="200">
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      await waitForQuill();

      expect(container.querySelector('.cutie-character-counter')).toBeNull();
    });

    it('counter-up renders initial state', async () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml"
          expected-length="200" class="qti-counter-up">
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      await waitForQuill();

      const counter = container.querySelector('.cutie-character-counter')!;
      expect(counter).not.toBeNull();
      expect(counter.textContent).toBe('0 / 200 suggested characters');
    });

    it('counter updates on Quill text-change', async () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml"
          expected-length="200" class="qti-counter-up">
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      await waitForQuill();

      mockQuillInstance.root.innerHTML = '<p>Hello</p>';
      simulateTextChange();

      const counter = container.querySelector('.cutie-character-counter')!;
      expect(counter.textContent).toBe('5 / 200 suggested characters');
    });

    it('counter-down shows over-limit state', async () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml"
          expected-length="5" class="qti-counter-down">
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      await waitForQuill();

      mockQuillInstance.root.innerHTML = '<p>Hello world</p>';
      simulateTextChange();

      const counter = container.querySelector('.cutie-character-counter')!;
      expect(counter.textContent).toBe('6 characters over suggested size');
      expect(counter.classList.contains('cutie-counter-over')).toBe(true);
    });
  });

  describe('data-max-characters', () => {
    it('shows counter with hard-limit wording', async () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml"
          data-max-characters="200" class="qti-counter-down">
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      await waitForQuill();

      const counter = container.querySelector('.cutie-character-counter')!;
      expect(counter).not.toBeNull();
      expect(counter.textContent).toBe('200 characters remaining');
    });

    it('defaults to counter-down when no counter class specified', async () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml"
          data-max-characters="200">
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      await waitForQuill();

      const counter = container.querySelector('.cutie-character-counter')!;
      expect(counter).not.toBeNull();
      expect(counter.textContent).toBe('200 characters remaining');
    });

    it('respects explicit qti-counter-up class', async () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml"
          data-max-characters="200" class="qti-counter-up">
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      await waitForQuill();

      const counter = container.querySelector('.cutie-character-counter')!;
      expect(counter.textContent).toBe('0 / 200 characters');
    });

    it('returns valid:false when Quill content exceeds limit', async () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml"
          data-max-characters="5">
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      await waitForQuill();

      mockQuillInstance.root.innerHTML = '<p>Hello world</p>';
      simulateTextChange();

      const result = itemState.collectAll();
      expect(result.valid).toBe(false);
    });

    it('sets aria-invalid and constraint error when over limit', async () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml"
          data-max-characters="5">
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      await waitForQuill();

      mockQuillInstance.root.innerHTML = '<p>Hello world</p>';
      simulateTextChange();

      itemState.collectAll();

      expect(mockQuillInstance.root.getAttribute('aria-invalid')).toBe('true');

      const constraintEl = container.querySelector('.cutie-constraint-text')!;
      expect(constraintEl.classList.contains('cutie-constraint-error')).toBe(true);
      expect(constraintEl.textContent).toBe('Maximum 5 characters allowed');
    });

    it('clears error when content goes under limit', async () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml"
          data-max-characters="20">
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      await waitForQuill();

      // Over limit
      mockQuillInstance.root.innerHTML = '<p>This is way too many characters</p>';
      simulateTextChange();
      itemState.collectAll();
      expect(mockQuillInstance.root.getAttribute('aria-invalid')).toBe('true');

      // Under limit
      mockQuillInstance.root.innerHTML = '<p>Short</p>';
      simulateTextChange();
      const result = itemState.collectAll();
      expect(result.valid).toBe(true);
      expect(mockQuillInstance.root.hasAttribute('aria-invalid')).toBe(false);
    });

    it('takes precedence over expected-length for counter', async () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml"
          expected-length="500" data-max-characters="200" class="qti-counter-down">
        </qti-extended-text-interaction>
      `);

      const fragment = transformInteraction(doc, itemState);
      const container = document.createElement('div');
      container.appendChild(fragment);
      await waitForQuill();

      const counter = container.querySelector('.cutie-character-counter')!;
      expect(counter.textContent).toBe('200 characters remaining');
    });
  });

  describe('Quill CSS injection', () => {
    it('registers the Quill snow CSS with the style manager', async () => {
      const doc = createQtiDocument(`
        <qti-extended-text-interaction response-identifier="R1" format="xhtml">
        </qti-extended-text-interaction>
      `);
      const styleManager: StyleManager = { addStyle: vi.fn(), hasStyle: () => false };

      const fragment = transformInteraction(doc, itemState, styleManager);
      const container = document.createElement('div');
      container.appendChild(fragment);
      await waitForQuill();

      expect(styleManager.addStyle).toHaveBeenCalledWith('cutie-quill-snow', '.ql-snow {}');
      expect(document.querySelector('link[rel="stylesheet"]')).toBeNull();
    });
  });

  describe('response change reporting', () => {
    it('reports every text-change with the raw value and no validation UI', async () => {
      const onResponseChange = vi.fn();
      const state = new ItemStateImpl(undefined, { onResponseChange });
      const doc = createQtiDocument(`
        <qti-response-declaration identifier="R1" cardinality="single" base-type="string">
          <qti-default-value><qti-value>&lt;p&gt;start&lt;/p&gt;</qti-value></qti-default-value>
        </qti-response-declaration>
        <qti-extended-text-interaction response-identifier="R1" format="xhtml" min-strings="1" data-min-characters="20">
        </qti-extended-text-interaction>
      `);

      const container = document.createElement('div');
      container.appendChild(transformInteraction(doc, state));
      await waitForQuill();

      // Restoring the default value is not a learner edit
      expect(onResponseChange).not.toHaveBeenCalled();

      mockQuillInstance.root.innerHTML = '<p>s</p>';
      simulateTextChange();
      mockQuillInstance.root.innerHTML = '<p>so</p>';
      simulateTextChange();

      expect(onResponseChange).toHaveBeenCalledTimes(2);
      expect(plainResponses(onResponseChange.mock.lastCall![0])).toEqual({ R1: '<p>so</p>' });
      expect(mockQuillInstance.root.hasAttribute('aria-invalid')).toBe(false);
      expect(container.querySelector('.cutie-constraint-error')).toBeNull();
    });
  });
});

describe('richTextInteraction evaluation', () => {
  let itemState: ItemStateImpl;

  beforeEach(() => {
    itemState = new ItemStateImpl();
  });

  function render(interactionAttrs: string, declaration: string): HTMLElement {
    const doc = createQtiDocument(`
      <qti-response-declaration identifier="R1" cardinality="single" base-type="string">
        ${declaration}
      </qti-response-declaration>
      <qti-extended-text-interaction response-identifier="R1" format="xhtml" ${interactionAttrs}></qti-extended-text-interaction>
    `);
    const container = document.createElement('div');
    container.appendChild(transformInteraction(doc, itemState));
    return container;
  }

  it('renders nothing when there is no correct response', async () => {
    const container = render('', '');
    await waitForQuill();
    expect(container.querySelector('.cutie-correct-answer-summary')).toBeNull();
  });

  it('shows the sanitized HTML correct answer, linked to the editor once loaded', async () => {
    const container = render(
      '',
      '<qti-correct-response><qti-value>&lt;p&gt;&lt;strong&gt;world&lt;/strong&gt;&lt;img src=x onerror="alert(1)"&gt;&lt;/p&gt;</qti-value></qti-correct-response>',
    );
    await waitForQuill();
    const summary = container.querySelector('.cutie-correct-answer-summary')!;
    const value = summary.querySelector('.cutie-correct-answer__value')!;
    expect(value.querySelector('strong')!.textContent).toBe('world');
    expect(value.querySelector('img')!.hasAttribute('onerror')).toBe(false);
    expect(container.querySelector('.ql-editor')!.getAttribute('aria-describedby')).toContain(summary.id);
  });
});
