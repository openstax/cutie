import { type Descendant, Node as SlateNode, Element as SlateNodeElement } from 'slate';
import type { SerializationContext } from '../../serialization/slateToXml.js';
import type { ConvertChildrenFn, ParserContext } from '../../serialization/xmlToSlate.js';
import { createXmlElement, isTextNode } from '../../serialization/xmlUtils.js';
import type { QtiGap, QtiGapText, SlateElement, XmlNode } from '../../types.js';
import { gapMatchInteractionConfig } from './config.js';
import { BANK_HEADING_ATTRIBUTE, isBankHeading } from './matchGroups.js';

/**
 * Create a default response declaration for a gap-match interaction
 */
function createDefaultResponseDeclaration(responseIdentifier: string): XmlNode {
  return {
    tagName: 'qti-response-declaration',
    attributes: {
      identifier: responseIdentifier,
      cardinality: 'multiple',
      'base-type': 'directedPair',
    },
    children: [],
  };
}

/**
 * Parse QTI gap-match interaction from XML
 */
function parseGapMatchInteraction(
  element: Element,
  convertChildren: ConvertChildrenFn,
  convertChildrenStructural: ConvertChildrenFn,
  context?: ParserContext
): SlateElement {
  const attributes: Record<string, string | undefined> = {};
  for (let i = 0; i < element.attributes.length; i++) {
    const attr = element.attributes[i];
    attributes[attr.name] = attr.value;
  }

  const responseId = attributes['response-identifier'] || '';

  // Get existing response declaration or create a default one
  const responseDeclaration =
    (responseId && context?.responseDeclarations.get(responseId)) ||
    createDefaultResponseDeclaration(responseId);

  // Separate choice elements from content
  const children = Array.from(element.childNodes);
  const choiceElements: Node[] = [];
  const contentElements: Node[] = [];
  const bankHeadings = new Map<string, string>();
  let promptElement: SlateElement | null = null;

  for (const child of children) {
    if (child.nodeType === Node.ELEMENT_NODE) {
      const el = child as Element;
      const tagName = el.tagName.toLowerCase();
      if (tagName === 'qti-gap-text' || tagName === 'qti-gap-img') {
        choiceElements.push(child);
      } else if (tagName === 'qti-prompt') {
        // Parse the prompt with the shared qti-prompt parser
        promptElement = convertChildrenStructural([el])[0] as SlateElement;
      } else if (isBankHeading(el)) {
        const gapId = el.getAttribute(BANK_HEADING_ATTRIBUTE) ?? '';
        if (!bankHeadings.has(gapId)) bankHeadings.set(gapId, el.textContent?.trim() ?? '');
      } else {
        contentElements.push(child);
      }
    } else if (isTextNode(child)) {
      // Include text nodes in content if they have meaningful content
      const text = child.textContent?.trim();
      if (text) {
        contentElements.push(child);
      }
    }
  }

  // Convert choices
  const choices = convertChildren(choiceElements);

  // Convert content (which includes qti-gap elements), and give each gap its
  // word-bank heading. A heading for a gap that isn't there is dropped.
  const content = convertChildren(contentElements);
  for (const node of content) {
    for (const [descendant] of SlateNode.descendants(node as SlateNode)) {
      if (!SlateNodeElement.isElement(descendant) || descendant.type !== 'qti-gap') continue;
      const gap = descendant as QtiGap;
      const heading = bankHeadings.get(gap.attributes.identifier);
      if (heading) gap.bankHeading = heading;
    }
  }

  return {
    type: 'qti-gap-match-interaction',
    children: [
      ...(promptElement ? [promptElement] : []),
      {
        type: 'gap-match-choices',
        children: choices.length > 0 ? choices : [createDefaultGapText('A')],
      },
      {
        type: 'gap-match-content',
        children: content.length > 0 ? content : [{ type: 'paragraph', children: [{ text: '' }], attributes: {} }],
      },
    ],
    attributes: {
      'response-identifier': responseId,
      shuffle: attributes['shuffle'],
      ...attributes,
    },
    responseDeclaration,
  } as SlateElement;
}

/**
 * Create a default gap-text element
 */
function createDefaultGapText(identifier: string): QtiGapText {
  return {
    type: 'qti-gap-text',
    children: [{ text: `Choice ${identifier}` }],
    attributes: { identifier, 'match-max': '1' },
  };
}

/**
 * Parse qti-gap-text element
 */
function parseGapText(
  element: Element,
  convertChildren: ConvertChildrenFn,
  _convertChildrenStructural: ConvertChildrenFn,
  _context?: ParserContext
): SlateElement {
  const attributes: Record<string, string | undefined> = {};
  for (let i = 0; i < element.attributes.length; i++) {
    const attr = element.attributes[i];
    attributes[attr.name] = attr.value;
  }

  const children = convertChildren(Array.from(element.childNodes));

  return {
    type: 'qti-gap-text',
    children: children.length > 0 ? children : [{ text: '' }],
    attributes: {
      identifier: attributes['identifier'] || '',
      'match-max': attributes['match-max'],
      'match-group': attributes['match-group'],
      fixed: attributes['fixed'],
      ...attributes,
    },
  } as SlateElement;
}

/**
 * Parse qti-gap-img element
 */
function parseGapImg(
  element: Element,
  _convertChildren: ConvertChildrenFn,
  _convertChildrenStructural: ConvertChildrenFn,
  _context?: ParserContext
): SlateElement {
  const attributes: Record<string, string | undefined> = {};
  for (let i = 0; i < element.attributes.length; i++) {
    const attr = element.attributes[i];
    attributes[attr.name] = attr.value;
  }

  // Find the img child element
  const imgElement = element.querySelector('img');
  const imgAttributes: Record<string, string | undefined> = {};
  if (imgElement) {
    for (let i = 0; i < imgElement.attributes.length; i++) {
      const attr = imgElement.attributes[i];
      imgAttributes[attr.name] = attr.value;
    }
  }

  return {
    type: 'qti-gap-img',
    children: [
      {
        type: 'image',
        children: [{ text: '' }],
        attributes: {
          src: imgAttributes['src'] || '',
          alt: imgAttributes['alt'],
          width: imgAttributes['width'],
          height: imgAttributes['height'],
          ...imgAttributes,
        },
      },
    ],
    attributes: {
      identifier: attributes['identifier'] || '',
      'match-max': attributes['match-max'],
      'match-group': attributes['match-group'],
      fixed: attributes['fixed'],
      ...attributes,
    },
  } as SlateElement;
}

/**
 * Parse qti-gap element (inline void)
 */
function parseGap(
  element: Element,
  _convertChildren: ConvertChildrenFn,
  _convertChildrenStructural: ConvertChildrenFn,
  _context?: ParserContext
): SlateElement {
  const attributes: Record<string, string | undefined> = {};
  for (let i = 0; i < element.attributes.length; i++) {
    const attr = element.attributes[i];
    attributes[attr.name] = attr.value;
  }

  return {
    type: 'qti-gap',
    children: [{ text: '' }],
    attributes: {
      identifier: attributes['identifier'] || '',
      'match-group': attributes['match-group'],
      ...attributes,
    },
  } as SlateElement;
}

/**
 * Serialize gap-match interaction to XML
 */
function serializeGapMatchInteraction(
  element: SlateElement & { type: 'qti-gap-match-interaction' },
  context: SerializationContext,
  convertChildren: (children: Descendant[], parent: Element | DocumentFragment) => void
): Element {
  const xmlElement = createXmlElement(context.doc, 'qti-gap-match-interaction');

  // Track response identifier
  const responseId = element.attributes['response-identifier'];
  if (responseId) {
    context.responseIdentifiers.push(responseId);

    // Add response declaration to context if present
    if (element.responseDeclaration) {
      context.responseDeclarations.set(responseId, element.responseDeclaration);
    }

    // Register interaction config for response processing generation
    context.responseConfigs.set(responseId, gapMatchInteractionConfig);
  } else {
    context.errors.push({
      type: 'missing-identifier',
      message: 'Gap-match interaction missing response-identifier',
    });
  }

  // Set attributes (except response-identifier which we handle specially)
  for (const [key, value] of Object.entries(element.attributes)) {
    if (value !== undefined) {
      xmlElement.setAttribute(key, value);
    }
  }

  // Serialize children - unwrap editor-only wrappers
  for (const child of element.children) {
    if ('type' in child) {
      if (child.type === 'gap-match-choices') {
        // Unwrap: serialize choice children directly to interaction, then
        // the word-bank headings (block content, so after the choices)
        convertChildren(child.children, xmlElement);
        appendBankHeadings(context.doc, xmlElement, element);
      } else if (child.type === 'gap-match-content') {
        // Unwrap: serialize content children directly to interaction
        convertChildren(child.children, xmlElement);
      } else {
        // qti-prompt (first child), or anything else, through its own serializer
        convertChildren([child], xmlElement);
      }
    }
  }

  return xmlElement;
}

/**
 * Append each gap's word-bank heading, in content order, tied to its gap
 */
function appendBankHeadings(doc: XMLDocument, parent: Element, interaction: SlateElement): void {
  for (const [node] of SlateNode.descendants(interaction as SlateNode)) {
    if (!SlateNodeElement.isElement(node) || node.type !== 'qti-gap') continue;
    const gap = node as QtiGap;
    const heading = gap.bankHeading?.trim();
    if (!gap.attributes.identifier || !heading) continue;
    const headingElement = createXmlElement(doc, 'h3');
    headingElement.setAttribute(BANK_HEADING_ATTRIBUTE, gap.attributes.identifier);
    headingElement.textContent = heading;
    parent.appendChild(headingElement);
  }
}

/**
 * Serialize gap-text element to XML
 */
function serializeGapText(
  element: SlateElement & { type: 'qti-gap-text' },
  context: SerializationContext,
  convertChildren: (children: Descendant[], parent: Element | DocumentFragment) => void
): Element {
  const xmlElement = createXmlElement(context.doc, 'qti-gap-text');

  // Set attributes
  for (const [key, value] of Object.entries(element.attributes)) {
    if (value !== undefined) {
      xmlElement.setAttribute(key, value);
    }
  }

  // Convert children (text content)
  convertChildren(element.children, xmlElement);

  return xmlElement;
}

/**
 * Serialize gap-img element to XML
 */
function serializeGapImg(
  element: SlateElement & { type: 'qti-gap-img' },
  context: SerializationContext,
  convertChildren: (children: Descendant[], parent: Element | DocumentFragment) => void
): Element {
  const xmlElement = createXmlElement(context.doc, 'qti-gap-img');

  // Set attributes (identifier, match-max, etc. - not image attributes)
  for (const [key, value] of Object.entries(element.attributes)) {
    if (value !== undefined) {
      xmlElement.setAttribute(key, value);
    }
  }

  // Convert children (image element)
  convertChildren(element.children, xmlElement);

  return xmlElement;
}

/**
 * Serialize gap element to XML (self-closing)
 */
function serializeGap(
  element: SlateElement & { type: 'qti-gap' },
  context: SerializationContext,
  _convertChildren: (children: Descendant[], parent: Element | DocumentFragment) => void
): Element {
  const xmlElement = createXmlElement(context.doc, 'qti-gap');

  // Set attributes
  for (const [key, value] of Object.entries(element.attributes)) {
    if (value !== undefined) {
      xmlElement.setAttribute(key, value);
    }
  }

  return xmlElement;
}

/**
 * Serialize gap-match-choices (editor-only wrapper) - returns DocumentFragment
 */
function serializeGapMatchChoices(
  element: SlateElement & { type: 'gap-match-choices' },
  context: SerializationContext,
  convertChildren: (children: Descendant[], parent: Element | DocumentFragment) => void
): DocumentFragment {
  const fragment = context.doc.createDocumentFragment();
  convertChildren(element.children, fragment);
  return fragment;
}

/**
 * Serialize gap-match-content (editor-only wrapper) - returns DocumentFragment
 */
function serializeGapMatchContent(
  element: SlateElement & { type: 'gap-match-content' },
  context: SerializationContext,
  convertChildren: (children: Descendant[], parent: Element | DocumentFragment) => void
): DocumentFragment {
  const fragment = context.doc.createDocumentFragment();
  convertChildren(element.children, fragment);
  return fragment;
}

/**
 * Export parsers and serializers as objects that can be spread
 */
export const gapMatchParsers: Record<
  string,
  (
    element: Element,
    convertChildren: ConvertChildrenFn,
    convertChildrenStructural: ConvertChildrenFn,
    context?: ParserContext
  ) => SlateElement
> = {
  'qti-gap-match-interaction': parseGapMatchInteraction,
  'qti-gap-text': parseGapText,
  'qti-gap-img': parseGapImg,
  'qti-gap': parseGap,
};

export const gapMatchSerializers: Record<
  string,
  (
    el: SlateElement,
    ctx: SerializationContext,
    convertChildren: (children: Descendant[], parent: Element | DocumentFragment) => void
  ) => Element | DocumentFragment | null
> = {
  'qti-gap-match-interaction': serializeGapMatchInteraction as any,
  'qti-gap-text': serializeGapText as any,
  'qti-gap-img': serializeGapImg as any,
  'qti-gap': serializeGap as any,
  'gap-match-choices': serializeGapMatchChoices as any,
  'gap-match-content': serializeGapMatchContent as any,
};
