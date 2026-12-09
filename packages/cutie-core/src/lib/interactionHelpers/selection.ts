/**
 * An interaction's max-choices (0 for no limit), falling back to the
 * interaction's default (from the QTI 3 XSD) when it's missing, negative or
 * not a number
 */
export function readMaxChoices(interaction: Element, defaultMaxChoices: number): number {
  const maxChoices = parseInt(interaction.getAttribute('max-choices') ?? '', 10);
  return Number.isNaN(maxChoices) || maxChoices < 0 ? defaultMaxChoices : maxChoices;
}
