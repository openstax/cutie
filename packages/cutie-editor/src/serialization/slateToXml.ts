import type { Descendant } from 'slate';
import { contentBodySerializers } from '../elements/contentBody/index.js';
import { feedbackBlockSerializers } from '../elements/feedback/feedbackBlock/index.js';
import { feedbackInlineSerializers } from '../elements/feedback/feedbackInline/index.js';
import { modalFeedbackSerializers } from '../elements/feedback/modalFeedback/index.js';
import { promptSerializers } from '../elements/prompt/index.js';
import { simpleChoiceSerializers } from '../elements/simpleChoice/index.js';
import { choiceSerializers } from '../interactions/choice/index.js';
import { extendedTextSerializers } from '../interactions/extendedText/index.js';
import { gapMatchSerializers } from '../interactions/gapMatch/index.js';
import { inlineChoiceSerializers } from '../interactions/inlineChoice/index.js';
import { matchSerializers } from '../interactions/match/index.js';
import { textEntrySerializers } from '../interactions/textEntry/index.js';
import { elementNeedsSpacers } from '../plugins/withQtiInteractions.js';
import type { DocumentMetadata, ResponseProcessingConfig, ResponseProcessingMode, SerializationResult, SlateElement, SlateText, TextAlign, ValidationError } from '../types.js';
import { applyMaximumScore } from '../utils/maximumScore.js';
import { isPlainParagraph } from '../utils/paragraph.js';
import { type GeneratedResponseProcessing, generateResponseProcessingXml } from '../utils/responseProcessingGenerator.js';
import { formatXmlDom } from './formatXmlDom.js';
import { domToXmlNode, type XmlNode, xmlNodeToDom } from './xmlNode.js';
import { createXmlDocument, createXmlElement } from './xmlUtils.js';

const QTI_NAMESPACE = 'http://www.imsglobal.org/xsd/imsqtiasi_v3p0';

/**
 * Internal result type that includes response declarations and processing config
 */
interface InternalSerializationResult extends Omit<SerializationResult, 'calculatedMaximumScore'> {
  responseDeclarations: Map<string, XmlNode>;
  outcomeDeclarations: Map<string, XmlNode>;
  responseProcessingConfig?: ResponseProcessingConfig;
  /** The item's outcome declarations as loaded, from the document metadata */
  loadedOutcomeDeclarations?: XmlNode[];
  feedbackIdentifiersUsed: Set<string>;
  /** Modal feedback elements to be inserted outside qti-item-body */
  modalFeedbackElements: Element[];
}

/**
 * Check if a node is a document metadata node
 */
function isDocumentMetadata(node: Descendant): node is DocumentMetadata {
  return 'type' in node && node.type === 'document-metadata';
}

/**
 * Check if a node is an empty, plain paragraph (only empty text, no attributes
 * or alignment). An empty paragraph with attributes, such as an anchor, is kept.
 */
function isEmptyParagraph(node: Descendant): boolean {
  if (!('type' in node) || node.type !== 'paragraph' || !isPlainParagraph(node)) {
    return false;
  }
  return node.children.every(
    (child) => 'text' in child && child.text === ''
  );
}

/**
 * Strip empty spacer paragraphs from nodes array.
 * These are added by the editor for cursor positioning but shouldn't be serialized.
 * Empty paragraphs serve no purpose in QTI content.
 */
function stripEmptySpacerParagraphs(nodes: Descendant[]): Descendant[] {
  return nodes.filter((node) => !isEmptyParagraph(node));
}

/**
 * Check if a child is a spacer paragraph: an empty paragraph next to an
 * element that the editor surrounds with spacers for cursor positioning.
 */
function isSpacerParagraph(siblings: Descendant[], index: number): boolean {
  if (!isEmptyParagraph(siblings[index])) return false;
  const isSpacedElement = (node: Descendant | undefined) =>
    node !== undefined && 'type' in node && elementNeedsSpacers(node);
  return isSpacedElement(siblings[index - 1]) || isSpacedElement(siblings[index + 1]);
}

/**
 * Serialize Slate document to QTI XML
 *
 * @param nodes - Slate descendants
 * @returns Serialization result with XML string, identifiers, and errors
 */
export function serializeSlateToXml(nodes: Descendant[]): InternalSerializationResult {
  const doc = createXmlDocument();
  const itemBody = doc.documentElement;

  const context: SerializationContext = {
    doc,
    responseIdentifiers: [],
    errors: [],
    responseDeclarations: new Map(),
    outcomeDeclarations: new Map(),
    feedbackIdentifiersUsed: new Set(),
    modalFeedbackElements: [],
  };

  // Extract document metadata if present (always at position [0])
  let responseProcessingConfig: ResponseProcessingConfig | undefined;
  let loadedOutcomeDeclarations: XmlNode[] | undefined;
  if (nodes.length > 0 && isDocumentMetadata(nodes[0])) {
    responseProcessingConfig = nodes[0].responseProcessing;
    loadedOutcomeDeclarations = nodes[0].outcomeDeclarations;
  }

  // Filter out metadata node and empty spacer paragraphs
  const contentNodes = nodes.filter((node) => !isDocumentMetadata(node));
  const nodesToSerialize = stripEmptySpacerParagraphs(contentNodes);

  // Convert Slate nodes to XML
  for (const node of nodesToSerialize) {
    const element = convertSlateNodeToXml(node, context);
    if (element) {
      itemBody.appendChild(element);
    }
  }

  // Check for duplicate response identifiers
  checkDuplicateIdentifiers(context);

  // Serialize to string
  const serializer = new XMLSerializer();
  const xml = serializer.serializeToString(doc);

  return {
    xml,
    responseIdentifiers: context.responseIdentifiers,
    errors: context.errors.length > 0 ? context.errors : undefined,
    responseDeclarations: context.responseDeclarations,
    outcomeDeclarations: context.outcomeDeclarations,
    responseProcessingConfig,
    loadedOutcomeDeclarations,
    feedbackIdentifiersUsed: context.feedbackIdentifiersUsed,
    modalFeedbackElements: context.modalFeedbackElements,
  };
}

/**
 * Serialization context for tracking state
 */
export interface SerializationContext {
  doc: XMLDocument;
  responseIdentifiers: string[];
  errors: ValidationError[];
  responseDeclarations: Map<string, XmlNode>;
  outcomeDeclarations: Map<string, XmlNode>;
  feedbackIdentifiersUsed: Set<string>;
  /** Container for modal feedback elements (serialized outside item-body) */
  modalFeedbackElements: Element[];
}

// Single contact point per interaction: spread all serializer objects
const interactionSerializers: Record<string, (el: SlateElement, ctx: SerializationContext, convertChildren: (children: Descendant[], parent: Element | DocumentFragment) => void) => Element | DocumentFragment | null> = {
  ...choiceSerializers,
  ...textEntrySerializers,
  ...inlineChoiceSerializers,
  ...extendedTextSerializers,
  ...gapMatchSerializers,
  ...matchSerializers,
  ...promptSerializers,
  ...simpleChoiceSerializers,
  ...feedbackInlineSerializers,
  ...feedbackBlockSerializers,
  ...modalFeedbackSerializers,
  ...contentBodySerializers,
};

/**
 * Converts children into a parent, skipping editor spacer paragraphs
 */
type ConvertChildren = (children: Descendant[], parent: Element | DocumentFragment) => void;

/**
 * Convert a Slate node to an XML element or text node
 */
function convertSlateNodeToXml(
  node: Descendant,
  context: SerializationContext
): Node | null {
  // Text node
  if ('text' in node) {
    return convertTextNodeToXml(node as SlateText, context);
  }

  // Element node
  const element = node as SlateElement;

  // Helper to convert children
  const convertChildren: ConvertChildren = (children, parent) => {
    for (const [index, child] of children.entries()) {
      if (isSpacerParagraph(children, index)) continue;
      const childNode = convertSlateNodeToXml(child, context);
      if (childNode) {
        parent.appendChild(childNode);
      }
    }
  };

  // Check interaction serializers first
  const serializer = interactionSerializers[element.type];
  if (serializer) {
    return serializer(element, context, convertChildren);
  }

  // Fall through to generic elements
  switch (element.type) {

    case 'qti-unknown':
      return convertUnknownQtiElement(element, context, convertChildren);

    case 'xhtml-element':
      return convertXhtmlElement(element, context, convertChildren);

    case 'paragraph':
      return convertParagraph(element, context, convertChildren);

    case 'div':
      return convertDiv(element, context, convertChildren);

    case 'span':
      return convertSpan(element, context, convertChildren);

    case 'heading':
      return convertHeading(element, context, convertChildren);

    case 'image':
      return convertImage(element, context);

    case 'line-break':
      return convertLineBreak(element, context);

    case 'list':
      return convertList(element, context, convertChildren);

    case 'list-item':
      return convertListItem(element, context, convertChildren);

    case 'strong':
      return convertStrong(element, context, convertChildren);

    case 'em':
      return convertEm(element, context, convertChildren);

    case 'blockquote':
      return convertBlockquote(element, context, convertChildren);

    case 'horizontal-rule':
      return convertHorizontalRule(element, context);

    default:
      // Unknown element type - treat as div
      return convertDiv(element as any, context, convertChildren);
  }
}

/**
 * Convert text node to XML text node (with formatting elements if needed)
 */
function convertTextNodeToXml(
  node: SlateText,
  context: SerializationContext
): Node | DocumentFragment {
  let textNode: Node = context.doc.createTextNode(node.text);

  // Wrap in formatting elements if needed (use QTI namespace for all elements)
  if (node.bold) {
    const strong = createXmlElement(context.doc, 'strong');
    strong.appendChild(textNode);
    textNode = strong;
  }

  if (node.italic) {
    const em = createXmlElement(context.doc, 'em');
    em.appendChild(textNode);
    textNode = em;
  }

  if (node.underline) {
    const u = createXmlElement(context.doc, 'u');
    u.appendChild(textNode);
    textNode = u;
  }

  if (node.code) {
    const code = createXmlElement(context.doc, 'code');
    code.appendChild(textNode);
    textNode = code;
  }

  if (node.strikethrough) {
    const s = createXmlElement(context.doc, 's');
    s.appendChild(textNode);
    textNode = s;
  }

  return textNode;
}

/**
 * Convert unknown QTI element
 */
function convertUnknownQtiElement(
  element: SlateElement & { type: 'qti-unknown' },
  context: SerializationContext,
  convertChildren: ConvertChildren
): Element | null {
  // Keep the declarations of responses bound inside the element, but only score
  // the ones the loaded response processing scored
  for (const [responseId, declaration] of Object.entries(element.responseDeclarations ?? {})) {
    context.responseDeclarations.set(responseId, declaration);
    if (element.scoredResponseIdentifiers?.includes(responseId)) {
      context.responseIdentifiers.push(responseId);
    }
  }

  // If we have raw XML, try to use that for perfect round-trip
  if (element.rawXml) {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(element.rawXml, 'application/xml');
      const imported = context.doc.importNode(doc.documentElement, true);
      return imported as Element;
    } catch {
      // Fall through to manual reconstruction
    }
  }

  // Otherwise, reconstruct from stored data
  const xmlElement = createXmlElement(context.doc, element.originalTagName);
  setAttributes(xmlElement, element.attributes);

  // Convert children if not void
  if (!element.isVoid) {
    convertChildren(element.children, xmlElement);
  }

  return xmlElement;
}

/**
 * Convert XHTML element without a dedicated type
 */
function convertXhtmlElement(
  element: SlateElement & { type: 'xhtml-element' },
  context: SerializationContext,
  convertChildren: ConvertChildren
): Element {
  const xmlElement = createXmlElement(context.doc, element.tagName);

  if (element.attributes) {
    setAttributes(xmlElement, element.attributes);
  }

  // Convert children if not void
  if (!element.isVoid) {
    convertChildren(element.children, xmlElement);
  }

  return xmlElement;
}

/**
 * Convert paragraph element
 */
function convertParagraph(
  element: SlateElement & { type: 'paragraph'; align?: TextAlign },
  context: SerializationContext,
  convertChildren: ConvertChildren
): Element {
  const xmlElement = createXmlElement(context.doc, 'p');

  if (element.attributes) {
    setAttributes(xmlElement, element.attributes);
  }

  // Add alignment to style attribute
  const style = buildStyleWithAlignment(element.attributes?.['style'], element.align);
  if (style) {
    xmlElement.setAttribute('style', style);
  }

  convertChildren(element.children, xmlElement);

  return xmlElement;
}

/**
 * Convert div element
 */
function convertDiv(
  element: SlateElement & { type: 'div' },
  context: SerializationContext,
  convertChildren: ConvertChildren
): Element {
  const xmlElement = createXmlElement(context.doc, 'div');

  if (element.attributes) {
    setAttributes(xmlElement, element.attributes);
  }

  convertChildren(element.children, xmlElement);

  return xmlElement;
}

/**
 * Convert span element
 */
function convertSpan(
  element: SlateElement & { type: 'span' },
  context: SerializationContext,
  convertChildren: ConvertChildren
): Element {
  const xmlElement = createXmlElement(context.doc, 'span');

  if (element.attributes) {
    setAttributes(xmlElement, element.attributes);
  }

  convertChildren(element.children, xmlElement);

  return xmlElement;
}

/**
 * Convert heading element
 */
function convertHeading(
  element: SlateElement & { type: 'heading'; align?: TextAlign },
  context: SerializationContext,
  convertChildren: ConvertChildren
): Element {
  const xmlElement = createXmlElement(context.doc, `h${element.level}`);

  if (element.attributes) {
    setAttributes(xmlElement, element.attributes);
  }

  // Add alignment to style attribute
  const style = buildStyleWithAlignment(element.attributes?.['style'], element.align);
  if (style) {
    xmlElement.setAttribute('style', style);
  }

  convertChildren(element.children, xmlElement);

  return xmlElement;
}

/**
 * Convert image element
 */
function convertImage(
  element: SlateElement & { type: 'image' },
  context: SerializationContext
): Element {
  const xmlElement = createXmlElement(context.doc, 'img');
  setAttributes(xmlElement, element.attributes);
  return xmlElement;
}

/**
 * Convert line break element
 */
function convertLineBreak(
  element: SlateElement & { type: 'line-break' },
  context: SerializationContext
): Element {
  const xmlElement = createXmlElement(context.doc, 'br');
  if (element.attributes) {
    setAttributes(xmlElement, element.attributes);
  }
  return xmlElement;
}

/**
 * Convert list element
 */
function convertList(
  element: SlateElement & { type: 'list' },
  context: SerializationContext,
  convertChildren: ConvertChildren
): Element {
  const tagName = element.ordered ? 'ol' : 'ul';
  const xmlElement = createXmlElement(context.doc, tagName);

  if (element.attributes) {
    setAttributes(xmlElement, element.attributes);
  }

  convertChildren(element.children, xmlElement);

  return xmlElement;
}

/**
 * Convert list item element
 */
function convertListItem(
  element: SlateElement & { type: 'list-item' },
  context: SerializationContext,
  convertChildren: ConvertChildren
): Element {
  const xmlElement = createXmlElement(context.doc, 'li');

  if (element.attributes) {
    setAttributes(xmlElement, element.attributes);
  }

  convertChildren(element.children, xmlElement);

  return xmlElement;
}

/**
 * Convert strong element
 */
function convertStrong(
  element: SlateElement & { type: 'strong' },
  context: SerializationContext,
  convertChildren: ConvertChildren
): Element {
  const xmlElement = createXmlElement(context.doc, 'strong');

  if (element.attributes) {
    setAttributes(xmlElement, element.attributes);
  }

  convertChildren(element.children, xmlElement);

  return xmlElement;
}

/**
 * Convert em element
 */
function convertEm(
  element: SlateElement & { type: 'em' },
  context: SerializationContext,
  convertChildren: ConvertChildren
): Element {
  const xmlElement = createXmlElement(context.doc, 'em');

  if (element.attributes) {
    setAttributes(xmlElement, element.attributes);
  }

  convertChildren(element.children, xmlElement);

  return xmlElement;
}

/**
 * Convert blockquote element
 */
function convertBlockquote(
  element: SlateElement & { type: 'blockquote'; align?: TextAlign },
  context: SerializationContext,
  convertChildren: ConvertChildren
): Element {
  const xmlElement = createXmlElement(context.doc, 'blockquote');

  if (element.attributes) {
    setAttributes(xmlElement, element.attributes);
  }

  // Add alignment to style attribute
  const style = buildStyleWithAlignment(element.attributes?.['style'], element.align);
  if (style) {
    xmlElement.setAttribute('style', style);
  }

  convertChildren(element.children, xmlElement);

  return xmlElement;
}

/**
 * Convert horizontal rule element
 */
function convertHorizontalRule(
  element: SlateElement & { type: 'horizontal-rule' },
  context: SerializationContext
): Element {
  const xmlElement = createXmlElement(context.doc, 'hr');
  if (element.attributes) {
    setAttributes(xmlElement, element.attributes);
  }
  return xmlElement;
}

/**
 * Set attributes on an XML element from attributes object
 */
function setAttributes(
  element: Element,
  attributes: Record<string, string | undefined>
): void {
  for (const [key, value] of Object.entries(attributes)) {
    if (value !== undefined) {
      element.setAttribute(key, value);
    }
  }
}

/**
 * Build style attribute with alignment included
 * Returns the merged style string, or undefined if no styles
 */
function buildStyleWithAlignment(
  existingStyle: string | undefined,
  align: TextAlign | undefined
): string | undefined {
  // Don't add text-align for left (it's the default)
  if (!align || align === 'left') return existingStyle;

  const alignStyle = `text-align: ${align}`;

  // If there's an existing style, remove any existing text-align and add the new one
  if (existingStyle) {
    // Remove existing text-align if present
    const filteredStyle = existingStyle
      .split(';')
      .map(s => s.trim())
      .filter(s => !s.toLowerCase().startsWith('text-align'))
      .join('; ');
    return filteredStyle ? `${filteredStyle}; ${alignStyle}` : alignStyle;
  }

  return alignStyle;
}

/**
 * Check for duplicate response identifiers
 */
function checkDuplicateIdentifiers(context: SerializationContext): void {
  const seen = new Map<string, number>();

  for (const id of context.responseIdentifiers) {
    const count = seen.get(id) || 0;
    seen.set(id, count + 1);
  }

  for (const [id, count] of seen.entries()) {
    if (count > 1) {
      context.errors.push({
        type: 'duplicate-identifier',
        message: `Duplicate response identifier: ${id} (used ${count} times)`,
        responseIdentifier: id,
      });
    }
  }
}

/**
 * Child order of qti-assessment-item, which QTI v3 defines as a sequence
 */
const ASSESSMENT_ITEM_CHILD_ORDER = [
  'qti-context-declaration',
  'qti-response-declaration',
  'qti-outcome-declaration',
  'qti-template-declaration',
  'qti-template-processing',
  'qti-assessment-stimulus-ref',
  'qti-companion-materials-info',
  'qti-stylesheet',
  'qti-item-body',
  'qti-catalog-info',
  'qti-response-processing',
  'qti-modal-feedback',
];

/**
 * Insert a child into the assessment item at its position in the sequence,
 * after any existing children of the same type
 */
function insertAssessmentItemChild(assessmentItem: Element, child: Element): void {
  const rank = ASSESSMENT_ITEM_CHILD_ORDER.indexOf(child.localName);
  const next = Array.from(assessmentItem.children).find(
    (sibling) => ASSESSMENT_ITEM_CHILD_ORDER.indexOf(sibling.localName) > rank
  );
  assessmentItem.insertBefore(child, next ?? null);
}

/**
 * Update response declarations in the assessment item
 *
 * Removes all existing response declarations and re-adds them from the collected
 * declarations map. This ensures that renamed or removed declarations don't leave
 * orphaned elements in the document.
 *
 * @param assessmentItem - The qti-assessment-item element
 * @param declarations - Map of response identifier to XmlNode
 * @param doc - The XML document
 */
function updateResponseDeclarations(
  assessmentItem: Element,
  declarations: Map<string, XmlNode>,
  doc: Document
): void {
  // Remove ALL existing response declarations
  // This is safe because all interactions, including passed-through unknown ones,
  // are serialized and add their declarations to the map, so we have a complete
  // picture of what should exist
  const existingDeclarations = assessmentItem.querySelectorAll('qti-response-declaration');
  for (const existing of existingDeclarations) {
    existing.remove();
  }

  // Insert all response declarations in sequence order
  for (const [, node] of declarations) {
    insertAssessmentItemChild(assessmentItem, xmlNodeToDom(node, doc));
  }
}

/**
 * Rebuild the outcome declarations of the assessment item.
 *
 * They are rebuilt from the item as loaded (the document metadata's snapshot)
 * and the current editor state, never from the XML being updated: that holds the
 * previous save, and undo only restores editor state, so anything taken from a
 * previous save couldn't be undone. The exception is a save that keeps the XML's
 * response processing because it couldn't be regenerated: those rules need the
 * declarations they were saved with, and the next save that works starts from the
 * item as loaded again.
 *
 * - SCORE follows the scoring mode (see applyScoringMode)
 * - MAXSCORE and SCORE's normal-maximum declare the maximum score (see
 *   applyMaximumScore)
 * - FEEDBACK is declared when feedback elements are used, and dropped when they
 *   aren't unless it has a default value (custom mode keeps it as loaded)
 * - intermediate score variables generated for sumScores replace loaded ones
 * - other outcome declarations are kept as loaded
 *
 * @param assessmentItem - The qti-assessment-item element
 * @param loaded - The outcome declarations as loaded, or undefined to use the item's own
 * @param config - The response processing config
 * @param feedbackIdentifiersUsed - Feedback identifiers used by feedback elements
 * @param generated - Intermediate score variables generated for sumScores mode
 * @param declaredMaximumScore - The maximum score generated response
 *   processing declares, for the modes that manage it
 * @param doc - The XML document
 */
function updateOutcomeDeclarations(
  assessmentItem: Element,
  loaded: XmlNode[] | undefined,
  config: ResponseProcessingConfig | undefined,
  feedbackIdentifiersUsed: Set<string>,
  generated: Map<string, XmlNode>,
  declaredMaximumScore: GeneratedResponseProcessing['declaredMaximumScore'],
  doc: Document
): void {
  const existing = Array.from(assessmentItem.querySelectorAll('qti-outcome-declaration'));
  const source = loaded ?? existing.map(domToXmlNode);
  for (const declaration of existing) {
    declaration.remove();
  }

  const mode = config?.mode;
  const manageFeedback = mode !== 'custom';
  const feedbackUsed = feedbackIdentifiersUsed.size > 0;
  const declarations: Element[] = [];

  for (const node of source) {
    const identifier = node.attributes['identifier'];
    const declaration = xmlNodeToDom(generated.get(identifier) ?? node, doc);

    if (identifier === 'FEEDBACK' && manageFeedback) {
      if (feedbackUsed) {
        // Cardinality "multiple" for the accumulation pattern we generate
        declaration.setAttribute('cardinality', 'multiple');
      } else if (!declaration.querySelector('qti-default-value')) {
        continue;
      }
    }
    declarations.push(declaration);
  }

  const declared = new Set(source.map((node) => node.attributes['identifier']));

  // Every managed mode uses SCORE: generated response processing sets it, and
  // manual grading is recorded on it
  if (!declared.has('SCORE') && (mode === 'allCorrect' || mode === 'sumScores' || mode === 'manual')) {
    const score = createXmlElement(doc, 'qti-outcome-declaration');
    score.setAttribute('identifier', 'SCORE');
    score.setAttribute('cardinality', 'single');
    score.setAttribute('base-type', 'float');
    const defaultValue = createXmlElement(doc, 'qti-default-value');
    const value = createXmlElement(doc, 'qti-value');
    value.textContent = '0';
    defaultValue.appendChild(value);
    score.appendChild(defaultValue);
    declarations.unshift(score);
  }

  const score = declarations.find((declaration) => declaration.getAttribute('identifier') === 'SCORE');
  if (score) {
    applyScoringMode(score, mode, doc);
  }
  applyMaximumScore(declarations, mode, declaredMaximumScore, doc);

  if (!declared.has('FEEDBACK') && manageFeedback && feedbackUsed) {
    const feedback = createXmlElement(doc, 'qti-outcome-declaration');
    feedback.setAttribute('identifier', 'FEEDBACK');
    feedback.setAttribute('cardinality', 'multiple');
    feedback.setAttribute('base-type', 'identifier');
    declarations.push(feedback);
  }

  for (const [identifier, node] of generated) {
    if (!declared.has(identifier)) {
      declarations.push(xmlNodeToDom(node, doc));
    }
  }

  // Inserted in order, after the response declarations
  for (const declaration of declarations) {
    insertAssessmentItemChild(assessmentItem, declaration);
  }
}

/**
 * Set a SCORE declaration (as loaded) up for the scoring mode.
 *
 * - manual: external-scored="human", and no default value, since a person sets
 *   it when grading (its points are declared by applyMaximumScore)
 * - allCorrect/sumScores: generated response processing sets SCORE, so a SCORE
 *   loaded as externally scored loses external-scored and the normal-maximum
 *   that described the external points, and gets a default value of 0
 * - custom: as loaded
 */
function applyScoringMode(
  score: Element,
  mode: ResponseProcessingMode | undefined,
  doc: Document
): void {
  if (mode === 'manual') {
    score.setAttribute('external-scored', 'human');
    score.querySelector('qti-default-value')?.remove();
  } else if ((mode === 'allCorrect' || mode === 'sumScores') && score.hasAttribute('external-scored')) {
    score.removeAttribute('external-scored');
    score.removeAttribute('normal-maximum');
    if (!score.querySelector('qti-default-value')) {
      const defaultValue = createXmlElement(doc, 'qti-default-value');
      const value = createXmlElement(doc, 'qti-value');
      value.textContent = '0';
      defaultValue.appendChild(value);
      score.appendChild(defaultValue);
    }
  }
}

/**
 * Update or replace the response processing element in the assessment item
 *
 * @returns What was generated, or without a config nothing. If core can't
 *   regenerate it, the existing response processing is kept and the config
 *   becomes custom, with the error to report.
 */
function updateResponseProcessing(
  assessmentItem: Element,
  config: ResponseProcessingConfig | undefined,
  responseIdentifiers: string[],
  outcomeDeclarations: Map<string, XmlNode>,
  feedbackIdentifiersUsed: Set<string>,
  doc: Document
): { generated?: GeneratedResponseProcessing; config?: ResponseProcessingConfig; error?: ValidationError } {
  // Remove existing response processing
  const existingRP = assessmentItem.querySelector('qti-response-processing');
  if (existingRP) {
    existingRP.remove();
  }

  // Generate new response processing if we have a config
  if (config) {
    let generated: GeneratedResponseProcessing;
    try {
      generated = generateResponseProcessingXml(config, responseIdentifiers, doc, feedbackIdentifiersUsed);
    } catch (error) {
      if (existingRP) insertAssessmentItemChild(assessmentItem, existingRP);
      const message = error instanceof Error ? error.message : String(error);
      return {
        config: { mode: 'custom' },
        error: { type: 'invalid-xml', message: `Couldn't regenerate response processing: ${message}` },
      };
    }
    for (const [identifier, node] of generated.intermediateOutcomeDeclarations ?? []) {
      outcomeDeclarations.set(identifier, node);
    }

    if (generated.responseProcessing) {
      insertAssessmentItemChild(assessmentItem, generated.responseProcessing);
    }
    return { generated, config };
  }
  return {};
}

/**
 * Update modal feedback elements in the assessment item.
 * Modal feedback lives outside qti-item-body, after qti-response-processing.
 *
 * @param assessmentItem - The qti-assessment-item element
 * @param modalFeedbackElements - Array of modal feedback elements to insert
 * @param doc - The XML document
 */
function updateModalFeedback(
  assessmentItem: Element,
  modalFeedbackElements: Element[],
  doc: Document
): void {
  // Remove existing modal feedback elements
  const existingModalFeedback = assessmentItem.querySelectorAll('qti-modal-feedback');
  for (const el of existingModalFeedback) {
    el.remove();
  }

  // Insert new modal feedback elements in sequence order
  for (const element of modalFeedbackElements) {
    insertAssessmentItemChild(assessmentItem, doc.importNode(element, true) as Element);
  }
}

/**
 * Check if a QTI XML string is empty or invalid
 */
function isEmptyDocument(xml: string): boolean {
  if (!xml || !xml.trim()) return true;
  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, 'application/xml');
  // cspell:ignore parsererror - standard DOM API element name
  return !!doc.querySelector('parsererror');
}

/**
 * Create a new minimal QTI assessment item document
 */
function createNewQtiDocument(): Document {
  const xmlString = `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="${QTI_NAMESPACE}"
                     identifier="new-item"
                     title="New Item"
                     adaptive="false"
                     time-dependent="false">
  <qti-item-body></qti-item-body>
</qti-assessment-item>`;
  return new DOMParser().parseFromString(xmlString, 'application/xml');
}

/**
 * Serialize Slate document back to full QTI XML document
 *
 * This function takes the original QTI XML and Slate nodes (representing item-body content),
 * and returns a complete QTI document with the item-body updated.
 *
 * @param nodes - Slate descendants representing the edited item-body content
 * @param originalQtiXml - Original full QTI XML document
 * @returns Serialization result with full QTI XML string, identifiers, and errors
 */
export function serializeSlateToQti(
  nodes: Descendant[],
  originalQtiXml: string
): SerializationResult {
  // Use new document if original is empty/invalid
  const parser = new DOMParser();
  const doc = isEmptyDocument(originalQtiXml)
    ? createNewQtiDocument()
    : parser.parseFromString(originalQtiXml, 'application/xml');

  // Find the assessment item element
  const assessmentItem = doc.querySelector('qti-assessment-item');
  if (!assessmentItem) {
    return {
      xml: originalQtiXml,
      responseIdentifiers: [],
      calculatedMaximumScore: null,
      errors: [{
        type: 'invalid-xml',
        message: 'Invalid QTI XML structure - no qti-assessment-item found',
      }],
    };
  }

  // Find the existing item-body element
  const oldItemBody = assessmentItem.querySelector('qti-item-body');
  if (!oldItemBody) {
    return {
      xml: originalQtiXml,
      responseIdentifiers: [],
      calculatedMaximumScore: null,
      errors: [{
        type: 'invalid-xml',
        message: 'Invalid QTI XML structure - no qti-item-body found',
      }],
    };
  }

  // Create new item-body with edited content
  const itemBodyResult = serializeSlateToXml(nodes);

  // Update response declarations using collected data from serialization
  updateResponseDeclarations(assessmentItem, itemBodyResult.responseDeclarations, doc);

  // Parse the new item-body (before response processing, which infers the
  // maximum score from the interactions)
  const newItemBodyDoc = parser.parseFromString(itemBodyResult.xml, 'application/xml');
  const newItemBody = newItemBodyDoc.documentElement;

  // Replace the old item-body with the new one
  const imported = doc.importNode(newItemBody, true);
  // Remove xmlns attribute - it's inherited from the parent qti-assessment-item
  imported.removeAttribute('xmlns');
  assessmentItem.replaceChild(imported, oldItemBody);

  const errors: ValidationError[] = [];
  // Update response processing based on the mode
  // This may populate outcomeDeclarations with intermediate score variables
  const { generated, config, error } = updateResponseProcessing(
    assessmentItem,
    itemBodyResult.responseProcessingConfig,
    itemBodyResult.responseIdentifiers,
    itemBodyResult.outcomeDeclarations,
    itemBodyResult.feedbackIdentifiersUsed,
    doc
  );
  if (error) errors.push(error);

  // Rebuild outcome declarations from the item as loaded and the editor state
  updateOutcomeDeclarations(
    assessmentItem,
    // Kept response processing needs the declarations it was saved with
    error ? undefined : itemBodyResult.loadedOutcomeDeclarations,
    config,
    itemBodyResult.feedbackIdentifiersUsed,
    itemBodyResult.outcomeDeclarations,
    generated?.declaredMaximumScore,
    doc
  );

  // Update modal feedback elements (inserted outside qti-item-body, before response-processing)
  updateModalFeedback(assessmentItem, itemBodyResult.modalFeedbackElements, doc);

  // Pretty-print the DOM before serializing
  formatXmlDom(doc.documentElement);

  // Serialize the complete document back to XML
  const serializer = new XMLSerializer();
  const fullXml = serializer.serializeToString(doc);

  return {
    xml: fullXml,
    responseIdentifiers: itemBodyResult.responseIdentifiers,
    errors: itemBodyResult.errors || errors.length ? [...(itemBodyResult.errors ?? []), ...errors] : undefined,
    calculatedMaximumScore: generated?.calculatedMaximumScore ?? null,
  };
}
