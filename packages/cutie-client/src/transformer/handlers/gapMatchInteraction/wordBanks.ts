import { type MatchGroupMember, matchGroupsAllow } from '../matchGroup.js';

/**
 * Custom attribute on a heading inside the interaction naming a gap; the
 * heading titles the word bank whose choices fill that gap
 */
export const BANK_HEADING_ATTRIBUTE = 'data-for-gap';

/**
 * Whether an element is a word-bank heading
 */
export function isBankHeading(element: Element): boolean {
  return /^h[1-6]$/.test(element.tagName.toLowerCase()) && element.hasAttribute(BANK_HEADING_ATTRIBUTE);
}

/**
 * One word bank: the gaps its choices may fill (in content order), the
 * choices, and the heading that titles it, if any
 */
export interface WordBank<Choice> {
  gapIds: string[];
  choices: Choice[];
  heading: Element | null;
}

/**
 * Plan one word bank per set of gaps, or return null to bank every choice
 * together.
 *
 * Choices that may fill the same gaps (by match-group) share a bank. Separate
 * banks are used when there are 2 or more such sets, or a set's gaps have a
 * heading, so the layout shows where each choice can go. They're used only
 * when no gap is fed by two banks: a choice that fits gaps of two banks would
 * misrepresent where it can go, so then every choice shares one bank (and the
 * headings are dropped).
 *
 * Banks follow the order of their gaps in the content, so shuffled choices
 * don't reorder them; choices that fit no gap come last.
 *
 * @param choices the choices, in display order
 * @param gaps the gaps, in content order
 * @param headings headings marked with BANK_HEADING_ATTRIBUTE, in content order
 */
export function planWordBanks<Choice extends MatchGroupMember>(
  choices: Choice[],
  gaps: MatchGroupMember[],
  headings: Element[]
): WordBank<Choice>[] | null {
  const banks = new Map<string, WordBank<Choice>>();
  for (const choice of choices) {
    const gapIds = gaps.filter((gap) => matchGroupsAllow(choice, gap)).map((gap) => gap.identifier);
    const key = gapIds.join(' ');
    const bank = banks.get(key) ?? { gapIds, choices: [], heading: null };
    bank.choices.push(choice);
    banks.set(key, bank);
  }

  const bankForGap = new Map<string, WordBank<Choice>>();
  for (const bank of banks.values()) {
    for (const gapId of bank.gapIds) {
      if (bankForGap.has(gapId)) return null;
      bankForGap.set(gapId, bank);
    }
  }

  for (const heading of headings) {
    const bank = bankForGap.get(heading.getAttribute(BANK_HEADING_ATTRIBUTE) ?? '');
    if (bank && !bank.heading) bank.heading = heading;
  }

  const planned = [...banks.values()];
  if (planned.length < 2 && !planned.some((bank) => bank.heading)) return null;

  const gapOrder = new Map(gaps.map((gap, index) => [gap.identifier, index]));
  const position = (bank: WordBank<Choice>): number =>
    bank.gapIds.length > 0 ? gapOrder.get(bank.gapIds[0]!)! : gaps.length;
  // Array.sort is stable, so banks that fit no gap keep their choice order
  return planned.sort((a, b) => position(a) - position(b));
}
