import { type MatchGroupMember, matchGroupsAllow } from '../matchGroup.js';

/**
 * Custom attribute on a qti-gap labeling the word bank of choices that fill
 * it. QTI has no vocabulary for labeling a word bank; a data attribute is its
 * extension point for behavior beyond the spec, and other delivery systems,
 * which show one shared bank, ignore it.
 */
export const BANK_LABEL_ATTRIBUTE = 'data-bank-label';

/**
 * A gap, as word-bank planning sees it: its match-group, and the label it
 * gives its bank, if any
 */
export interface BankGap extends MatchGroupMember {
  bankLabel: string | null;
}

/**
 * The bank label an authored qti-gap gives, or null if it gives none
 */
export function parseBankLabel(gap: Element): string | null {
  return gap.getAttribute(BANK_LABEL_ATTRIBUTE)?.trim() || null;
}

/**
 * One word bank: the gaps its choices may fill (in content order), the
 * choices, and its label, if any
 */
export interface WordBank<Choice> {
  gapIds: string[];
  choices: Choice[];
  label: string | null;
}

/**
 * Plan one word bank per set of gaps, or return null to bank every choice
 * together.
 *
 * Choices that may fill the same gaps (by match-group) share a bank. Separate
 * banks are used when there are 2 or more such sets, or a set's gaps label
 * their bank, so the layout shows where each choice can go. They're used only
 * when no gap is fed by two banks: a choice that fits gaps of two banks would
 * misrepresent where it can go, so then every choice shares one bank (and the
 * labels are dropped).
 *
 * A bank takes the label of the first of its gaps that has one. Banks follow
 * the order of their gaps in the content, so shuffled choices don't reorder
 * them; choices that fit no gap come last.
 *
 * @param choices the choices, in display order
 * @param gaps the gaps, in content order
 */
export function planWordBanks<Choice extends MatchGroupMember>(
  choices: Choice[],
  gaps: BankGap[]
): WordBank<Choice>[] | null {
  const banks = new Map<string, WordBank<Choice>>();
  for (const choice of choices) {
    const allowed = gaps.filter((gap) => matchGroupsAllow(choice, gap));
    const key = allowed.map((gap) => gap.identifier).join(' ');
    const bank = banks.get(key) ?? {
      gapIds: allowed.map((gap) => gap.identifier),
      choices: [],
      label: allowed.find((gap) => gap.bankLabel)?.bankLabel ?? null,
    };
    bank.choices.push(choice);
    banks.set(key, bank);
  }

  const fedGaps = new Set<string>();
  for (const bank of banks.values()) {
    for (const gapId of bank.gapIds) {
      if (fedGaps.has(gapId)) return null;
      fedGaps.add(gapId);
    }
  }

  const planned = [...banks.values()];
  if (planned.length < 2 && !planned.some((bank) => bank.label)) return null;

  const gapOrder = new Map(gaps.map((gap, index) => [gap.identifier, index]));
  const position = (bank: WordBank<Choice>): number =>
    bank.gapIds.length > 0 ? gapOrder.get(bank.gapIds[0]!)! : gaps.length;
  // Array.sort is stable, so banks that fit no gap keep their choice order
  return planned.sort((a, b) => position(a) - position(b));
}
