/**
 * Where an element is, for an error message: the path to it from its nearest
 * ancestor with an identifier, such as
 * `qti-response-declaration RESPONSE > qti-correct-response > qti-value`
 */
export function elementPath(element: Element): string {
  const path: string[] = [];
  for (let node: Node | null = element; node?.nodeType === 1; node = node.parentNode) {
    const { localName } = node as Element;
    const identifier = node === element ? null : (node as Element).getAttribute('identifier');
    path.unshift(identifier ? `${localName} ${identifier}` : localName);
    if (identifier) break;
  }
  return path.join(' > ');
}
