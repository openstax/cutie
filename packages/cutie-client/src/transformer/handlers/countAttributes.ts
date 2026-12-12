/**
 * A count attribute, such as max-associations or match-max (0 for no limit),
 * falling back to its default (from the QTI 3 XSD) when it's missing,
 * negative or not a number
 */
export function parseCount(element: Element, attribute: string, fallback: number): number {
  const parsed = parseInt(element.getAttribute(attribute) ?? '', 10);
  return isNaN(parsed) || parsed < 0 ? fallback : parsed;
}
