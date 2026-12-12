/**
 * An interaction's count limit, such as max-choices or max-associations (0
 * for no limit), falling back to the interaction's default (from the QTI 3
 * XSD) when it's missing, negative or not a number
 */
export function readCountLimit(interaction: Element, attribute: string, defaultLimit: number): number {
  const limit = parseInt(interaction.getAttribute(attribute) ?? '', 10);
  return Number.isNaN(limit) || limit < 0 ? defaultLimit : limit;
}
