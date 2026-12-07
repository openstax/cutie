// cspell:ignore subgrid
import { addAriaDescribedBy } from '../../../utils/aria.js';
import type { TransformContext } from '../../types.js';
import { answerMarkId, cloneLabel, markAnswer } from '../evaluation/index.js';
import { choiceLabelId, type MatchChoice, renderChoiceContent } from './choices.js';
import { MatchController } from './controller.js';
import type { DirectedPair, MatchPresentation, PresentationInput } from './presentation.js';
import { matchColumnStyles, matchColumnStylesId } from './styles.js';

/**
 * Plan one word bank per target column, or return null to bank every source
 * together. Per-column banks are used when the sources' match-groups partition
 * them into the target columns: every source names exactly one target
 * identifier, and every target is named by at least one source.
 */
function planColumnBanks(
  sources: MatchChoice[],
  targets: MatchChoice[]
): Map<string, MatchChoice[]> | null {
  const banks = new Map<string, MatchChoice[]>();
  for (const target of targets) {
    banks.set(target.choice.id, []);
  }

  for (const source of sources) {
    const groups = source.choice.matchGroups;
    const bank = groups.length === 1 ? banks.get(groups[0]) : undefined;
    if (!bank) return null;
    bank.push(source);
  }

  for (const bank of banks.values()) {
    if (bank.length === 0) return null;
  }

  return banks;
}

/**
 * Draw the interaction as word banks over target columns of slots.
 */
export function createColumns(input: PresentationInput): MatchPresentation {
  const { container, context, responseIdentifier, maxAssociations, sources, targets } = input;
  const controller = new MatchController(responseIdentifier, context, container, maxAssociations);
  const columnBanks = planColumnBanks(sources, targets);
  container.classList.add(
    columnBanks ? 'cutie-match-interaction--column-banks' : 'cutie-match-interaction--shared-bank'
  );
  // The room the layout needs depends on the column count (see matchColumnStyles)
  container.setAttribute('data-match-columns', String(targets.length));
  context.styleManager?.addStyle(matchColumnStylesId(targets.length), matchColumnStyles(targets.length));

  // The bank(s) come before the target slots in the DOM because the QTI
  // vocabulary asks for choices to be presented before targets to assistive
  // technology; qti-choices-* only repositions them visually.
  const body = document.createElement('div');
  body.className = 'cutie-match-body';
  if (!columnBanks) {
    body.appendChild(createBank(sources, { label: 'Available choices' }, controller, context));
  }

  const columnsRow = document.createElement('div');
  columnsRow.className = 'cutie-match-columns';
  for (const target of targets) {
    columnsRow.appendChild(createColumn(target, columnBanks, controller, context, responseIdentifier));
  }
  body.appendChild(columnsRow);
  container.appendChild(body);

  return {
    controller,
    drawKey: (pairs) => drawKey(container, pairs, responseIdentifier),
    setReadOnly: (readOnly) => controller.setReadOnly(readOnly),
  };
}

/**
 * Create a word bank (a listbox) of source choices, named either by a
 * referenced element (aria-labelledby — e.g. its column's header) or a
 * literal string, and register its sources with the controller.
 */
function createBank(
  sources: MatchChoice[],
  naming: { label: string } | { labelledBy: string },
  controller: MatchController,
  context: TransformContext
): HTMLElement {
  const bank = document.createElement('div');
  bank.className = 'cutie-match-bank';
  bank.setAttribute('role', 'listbox');
  if ('labelledBy' in naming) {
    bank.setAttribute('aria-labelledby', naming.labelledBy);
  } else {
    bank.setAttribute('aria-label', naming.label);
  }

  for (const source of sources) {
    bank.appendChild(createSourceChoice(source, controller, context));
  }

  controller.registerBank(bank);
  return bank;
}

/**
 * Create a source choice and register it with the controller. The
 * controller seeds its tabindex once every bank is built.
 */
function createSourceChoice(
  source: MatchChoice,
  controller: MatchController,
  context: TransformContext
): HTMLElement {
  const { id, matchMax } = source.choice;

  const choiceDiv = document.createElement('div');
  choiceDiv.className = 'cutie-match-choice';
  choiceDiv.setAttribute('role', 'option');
  choiceDiv.setAttribute('aria-selected', 'false');
  choiceDiv.setAttribute('data-identifier', id);
  choiceDiv.setAttribute('data-match-max', String(matchMax));
  choiceDiv.setAttribute('tabindex', '-1');
  choiceDiv.setAttribute('draggable', 'true');

  const labelSpan = document.createElement('span');
  labelSpan.className = 'cutie-match-choice-label';
  labelSpan.appendChild(renderChoiceContent(source, context));
  choiceDiv.appendChild(labelSpan);

  controller.registerSource(source.choice, choiceDiv);

  return choiceDiv;
}

/**
 * Create a target column. With its own bank, its header labels the bank,
 * over it, and each empty slot shows the header's content as a placeholder;
 * otherwise the header is over its slots.
 */
function createColumn(
  target: MatchChoice,
  columnBanks: Map<string, MatchChoice[]> | null,
  controller: MatchController,
  context: TransformContext,
  responseIdentifier: string
): HTMLElement {
  const targetId = target.choice.id;

  const column = document.createElement('div');
  column.className = 'cutie-match-column';
  column.setAttribute('data-target-id', targetId);

  const header = document.createElement('div');
  header.className = 'cutie-match-target-header';
  const labelId = choiceLabelId(responseIdentifier, targetId);
  header.id = labelId;
  header.appendChild(renderChoiceContent(target, context));

  // The slots (+ the key, once answers are shown) share the target grid area
  // so qti-choices-* positioning places them together opposite the bank.
  const targetArea = document.createElement('div');
  targetArea.className = 'cutie-match-target';
  // The target's classes (QTI shared vocabulary, e.g. qti-valign-*) go on its
  // slots' area, not its bank; with a bank of its own, its header sits outside
  // this area, over the bank
  const targetClasses = target.element.getAttribute('class');
  if (targetClasses) {
    targetArea.classList.add(...targetClasses.split(/\s+/).filter(Boolean));
  }

  const slots = document.createElement('div');
  slots.className = 'cutie-match-slots';
  slots.setAttribute('role', 'group');
  slots.setAttribute('aria-labelledby', labelId);

  const bankSources = columnBanks?.get(targetId);
  if (bankSources) {
    // The header and the bank it names, placed together by qti-choices-*
    const sourceArea = document.createElement('div');
    sourceArea.className = 'cutie-match-source';
    const bank = createBank(bankSources, { labelledBy: labelId }, controller, context);
    bank.setAttribute('data-target-id', targetId);
    sourceArea.append(header, bank);
    column.appendChild(sourceArea);
    controller.registerTarget(target.choice, slots, header);
  } else {
    targetArea.appendChild(header);
    controller.registerTarget(target.choice, slots);
  }

  targetArea.appendChild(slots);
  column.appendChild(targetArea);

  return column;
}

/**
 * The correct-answer key, slot by slot, as on option boxes (a slot looks like
 * one): a filled slot whose source belongs in the column says "Correct
 * answer", inside its border; one whose source doesn't gets nothing. Under the column's
 * slots, in its key area, each source that belongs in the column and wasn't placed there is
 * drawn as a box of its own with a slot's grey edge, holding the source and,
 * in the same place as on a placed one, "Correct answer", as a missed option
 * box is labelled.
 */
function drawKey(
  container: HTMLElement,
  pairs: DirectedPair[],
  responseIdentifier: string
): void {
  // The sources' rendered labels (images, math), copied into the key
  const labels = new Map<string, Element>();
  for (const choice of container.querySelectorAll<HTMLElement>('.cutie-match-choice')) {
    const id = choice.getAttribute('data-identifier');
    const label = choice.querySelector('.cutie-match-choice-label');
    if (id && label) labels.set(id, label);
  }
  const labelOf = (sourceId: string): Node | string => {
    const label = labels.get(sourceId);
    return label ? cloneLabel(label) : sourceId;
  };

  const correctByTarget = new Map<string, Set<string>>();
  for (const { source, target } of pairs) {
    correctByTarget.set(target, (correctByTarget.get(target) ?? new Set()).add(source));
  }

  let index = 0;
  for (const column of container.querySelectorAll<HTMLElement>('.cutie-match-column')) {
    const targetId = column.getAttribute('data-target-id');
    const slots = column.querySelector<HTMLElement>('.cutie-match-slots');
    if (!targetId || !slots) continue;
    const correct = correctByTarget.get(targetId) ?? new Set<string>();

    const placed = new Set<string>();
    for (const slot of slots.querySelectorAll<HTMLElement>('.cutie-match-slot')) {
      const sourceId = slot.getAttribute('data-source-id');
      if (!sourceId) continue;
      placed.add(sourceId);
      const mark = markAnswer({
        host: slot,
        facts: { yours: true, correct: correct.has(sourceId) },
        placement: 'cell',
        // "Correct answer", as on an option box, which a slot looks like
        id: answerMarkId(responseIdentifier, index++),
      });
      if (mark) {
        // The slot and its mark in one box, so the mark sits inside the
        // slot's border, at the bottom (see styles); the mark comes first,
        // so it's read before the slot's value
        const pair = document.createElement('div');
        pair.className = 'cutie-match-slot-pair';
        slot.replaceWith(pair);
        pair.append(mark, slot);
      }
    }

    // Each source that belongs in the column and wasn't placed there, as a
    // slot of its own outlined in the key color, labelled like a placed one.
    // They go in a key area of their own, after the slots: the key row the
    // columns share (see styles), so the slots keep their alignment in the
    // slot row once answers are shown.
    let key: HTMLElement | null = null;
    for (const sourceId of [...correct].filter((id) => !placed.has(id))) {
      const mark = markAnswer({
        facts: { yours: false, correct: true },
        placement: 'cell',
        id: answerMarkId(responseIdentifier, index++),
        correctValues: [labelOf(sourceId)],
        valueShape: 'slot',
      });
      if (!mark) continue;
      if (!key) {
        key = document.createElement('div');
        key.className = 'cutie-match-key';
        slots.after(key);
      }
      key.append(mark);
      // The column's group is described by what it's missing
      addAriaDescribedBy(slots, mark.id);
    }
  }
}
