/**
 * DOM traversal utilities for QTI processing
 */

/**
 * Generator that yields child element nodes (lazy evaluation)
 * More efficient than creating arrays for iteration
 *
 * @param element - Parent element to traverse
 * @yields Child elements (nodeType === 1)
 */
export function* getChildElements(element: Element): Generator<Element> {
  for (let i = 0; i < element.childNodes.length; i++) {
    const node = element.childNodes[i];
    if (node.nodeType === 1) { // ELEMENT_NODE
      yield node as Element;
    }
  }
}

/**
 * The child elements with the given local name
 */
export function childElementsNamed(element: Element, localName: string): Element[] {
  return [...getChildElements(element)].filter((child) => child.localName === localName);
}

/**
 * Gets the first child element node
 *
 * @param element - Parent element
 * @returns First child element or null if none found
 */
export function getFirstChildElement(element: Element): Element | null {
  for (let i = 0; i < element.childNodes.length; i++) {
    const node = element.childNodes[i];
    if (node.nodeType === 1) { // ELEMENT_NODE
      return node as Element;
    }
  }
  return null;
}

/**
 * Find the closest ancestor element with the given local name
 *
 * @param element - Element to start from (not itself a candidate)
 * @param localName - Local name of the ancestor to find
 * @returns The ancestor, or null if there's none
 */
export function findAncestor(element: Element, localName: string): Element | null {
  for (let node = element.parentNode; node; node = node.parentNode) {
    if (node.nodeType === 1 && (node as Element).localName === localName) {
      return node as Element;
    }
  }
  return null;
}

/**
 * The elements with the given identifier attribute
 */
export function byIdentifier(elements: Element[], identifier: string): Element[] {
  return elements.filter((element) => element.getAttribute('identifier') === identifier);
}

/**
 * The identifier attributes of the elements that have one, in order
 */
export function identifiersOf(elements: Element[]): string[] {
  return elements
    .map((element) => element.getAttribute('identifier'))
    .filter((identifier): identifier is string => identifier !== null);
}

/**
 * Copies every attribute of one element onto another, each in its own
 * namespace, so prefixed attributes (xml:lang) and namespace declarations
 * (xmlns:m) carry over as namespaced attributes, not plain names with a colon
 *
 * @param from - Element to copy attributes from
 * @param to - Element to copy them onto
 */
export function copyAttributes(from: Element, to: Element): void {
  for (const attribute of Array.from(from.attributes)) {
    to.setAttributeNS(attribute.namespaceURI, attribute.name, attribute.value);
  }
}
