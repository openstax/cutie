import type { IdScope } from '../../idScope.js';
import type { TransformContext } from '../../types.js';
import { answerMarkParts, markAnswer, parseDirectedPair } from '../evaluation/index.js';
import { choiceLabelId, renderChoiceContent } from './choices.js';
import type { MatchKey, MatchPresentation, PresentationInput } from './presentation.js';
import { TabularMatchController } from './tabularController.js';

/**
 * A header cell, its content wrapped so qti-header-hidden can hide it
 * visually while it still names the cells.
 */
function createHeader(content: Node, scope: 'row' | 'col', id?: string): HTMLTableCellElement {
  const header = document.createElement('th');
  header.scope = scope;
  if (id) header.id = id;
  const wrapper = document.createElement('span');
  wrapper.className = 'cutie-match-table-header-content';
  wrapper.appendChild(content);
  header.appendChild(wrapper);
  return header;
}

/**
 * Draw the interaction as a table (qti-match-tabular): the first match set's
 * choices are the row headers, the second's the column headers, and each
 * cell holds the input for its row→column pair. qti-header-hidden hides the
 * column headers visually (they still name each cell's input), and
 * data-first-column-header is the text of the top-left header cell.
 */
export function createTable(input: PresentationInput): MatchPresentation {
  const { element, container, context, responseIdentifier, maxAssociations, sources, targets } = input;
  const controller = new TabularMatchController(responseIdentifier, context, container, maxAssociations);
  container.classList.add('cutie-match-interaction--tabular');
  const labelId = (choiceId: string) => choiceLabelId(context.ids, responseIdentifier, choiceId);

  const table = document.createElement('table');
  table.className = 'cutie-match-table';

  const headerRow = document.createElement('tr');
  const firstColumnHeader = element.getAttribute('data-first-column-header');
  if (firstColumnHeader) {
    const corner = createHeader(document.createTextNode(firstColumnHeader), 'col');
    corner.className = 'cutie-match-table-corner';
    headerRow.appendChild(corner);
  } else {
    headerRow.appendChild(document.createElement('td'));
  }
  for (const target of targets) {
    controller.registerTarget(target.choice);
    headerRow.appendChild(createHeader(renderChoiceContent(target, context), 'col', labelId(target.choice.id)));
  }
  table.createTHead().appendChild(headerRow);

  // Every choice is registered before any row is drawn: whether a row is a
  // radio group depends on all of them
  for (const source of sources) {
    controller.registerSource(source.choice);
  }

  const tbody = table.createTBody();
  let cellIndex = 0;
  for (const source of sources) {
    const sourceId = source.choice.id;
    const row = tbody.insertRow();
    row.appendChild(createHeader(renderChoiceContent(source, context), 'row', labelId(sourceId)));
    for (const target of targets) {
      const cellInput = document.createElement('input');
      cellInput.type = controller.isRadioRow(sourceId) ? 'radio' : 'checkbox';
      cellInput.name = context.ids.id('match-name', responseIdentifier, sourceId);
      cellInput.value = `${sourceId} ${target.choice.id}`;
      cellInput.setAttribute('aria-labelledby', `${labelId(sourceId)} ${labelId(target.choice.id)}`);

      // Read only as the input's description, while the cell can't be chosen
      const reason = document.createElement('span');
      reason.id = context.ids.id('match-reason', responseIdentifier, String(cellIndex++));
      reason.hidden = true;

      // The label makes the whole cell clickable; the input is named by its headers
      const cell = document.createElement('label');
      cell.className = 'cutie-match-cell';
      cell.append(cellInput, reason);
      row.insertCell().appendChild(cell);

      controller.registerCell(sourceId, target.choice.id, cellInput, reason);
    }
  }

  const scroller = document.createElement('div');
  scroller.className = 'cutie-match-table-scroll';
  scroller.appendChild(table);
  // The frame draws a shadow at an edge with more to scroll to, over the cells
  const frame = document.createElement('div');
  frame.className = 'cutie-match-table-frame';
  frame.appendChild(scroller);
  container.appendChild(frame);
  makeScrollable(scroller, container, context);

  return {
    controller,
    drawKey: (key) => drawKey(table, key, responseIdentifier, context.ids),
    setReadOnly: (readOnly) => controller.setReadOnly(readOnly),
  };
}

/**
 * Wide tables scroll rather than overflow the item. While the table overflows,
 * the scroll container is a named region in the tab order, so it can be
 * scrolled from the keyboard even when its inputs can't take focus (when the
 * response is read-only), and its frame shows which edges have more to
 * scroll to (data-cutie-more-start / -end, see the frame's shadows).
 */
function makeScrollable(scroller: HTMLElement, container: HTMLElement, context: TransformContext): void {
  if (typeof ResizeObserver === 'undefined') return;

  const frame = scroller.parentElement;
  const showEdges = () => {
    const more = scroller.scrollWidth - scroller.clientWidth;
    // scrollLeft runs negative in right-to-left content
    const scrolled = Math.abs(scroller.scrollLeft);
    frame?.toggleAttribute('data-cutie-more-start', more > 1 && scrolled > 1);
    frame?.toggleAttribute('data-cutie-more-end', more > 1 && scrolled < more - 1);
  };
  scroller.addEventListener('scroll', showEdges, { passive: true });

  const update = () => {
    showEdges();
    if (scroller.scrollWidth > scroller.clientWidth) {
      scroller.setAttribute('tabindex', '0');
      scroller.setAttribute('role', 'region');
      // Named like the interaction: by its prompt, or its fallback label
      const labelledBy = container.getAttribute('aria-labelledby');
      if (labelledBy) {
        scroller.setAttribute('aria-labelledby', labelledBy);
      } else {
        scroller.setAttribute('aria-label', container.getAttribute('aria-label') ?? '');
      }
    } else {
      for (const attribute of ['tabindex', 'role', 'aria-labelledby', 'aria-label']) {
        scroller.removeAttribute(attribute);
      }
    }
  };

  const observer = new ResizeObserver(update);
  observer.observe(scroller);
  observer.observe(scroller.firstElementChild!);
  context.onCleanup?.(() => observer.disconnect());
}

/**
 * The correct-answer key of a table, as in a choice interaction: each cell
 * the learner chose and the key grades, or the key shows as missing, gets its mark (see markAnswer) under
 * its input, outside the label so it is read in its own right, and
 * describing the input. The checked input alone says which cells are the
 * learner's; nothing is drawn on the cell. Nothing is reserved before
 * answers are shown: rows with marked cells grow by the mark's height.
 */
function drawKey(table: HTMLTableElement, key: MatchKey, responseIdentifier: string, ids: IdScope): void {
  table.classList.add('cutie-match-table--evaluated');
  // Each cell's input holds its pair, "source target"
  const cells = Array.from(table.querySelectorAll<HTMLElement>('.cutie-match-cell')).flatMap((cell) => {
    const input = cell.querySelector('input');
    const td = cell.closest('td');
    const pair = input ? parseDirectedPair(input.value) : null;
    return input && td && pair ? [{ input, td, ...pair }] : [];
  });
  const holdingAt = (target: string) =>
    cells.filter((cell) => cell.target === target && cell.input.checked).map((cell) => cell.source);

  cells.forEach(({ input, td, source, target }, index) => {
    const mark = markAnswer({
      host: td,
      describes: input,
      facts: input.checked
        ? { yours: true, grade: key.grade(source, target) }
        : { yours: false, missed: key.shownAt(target, holdingAt(target)).includes(source) },
      placement: 'cell',
      ids,
      idParts: answerMarkParts(responseIdentifier, `cell-${index}`),
    });
    if (mark) td.appendChild(mark);
  });
}

