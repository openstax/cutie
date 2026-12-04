import { CONTENT_CONTAINER } from '../../styles/breakpoints.js';
import type { StyleManager } from '../types.js';

/**
 * Stacking (qti-choices-stacking-N): up to N columns, each at least
 * MIN_COLUMN_EM, fewer (down to one) where they don't fit. The QTI shared
 * vocabulary leaves the column count to presentation; its one rule is the
 * order, kept at every column count: "Z" (across, then down) for horizontal
 * stacking, "reverse N" (down each column, then across) for vertical. The
 * DOM, keyboard and reading order is always the choice order.
 *
 * Written as CSS here (container query conditions can't read custom
 * properties) and shared between interactions of the same shape: each
 * stylesheet is keyed by a class carrying its numbers, and added once.
 */

/** A column's least width: a choice label, a control and a few words of option text */
const MIN_COLUMN_EM = 12;
/** The gap between options, stacked or not (the group's own gap) */
export const CHOICE_GAP_EM = 0.5;

/** The styles every stacked interaction shares, whatever its shape */
const STACKED_STYLE_ID = 'cutie-choice-stack';
const STACKED_STYLES = `
  .cutie-choice-interaction--stacked > .cutie-simple-choice-group--stacked > legend {
    grid-column: 1 / -1;
  }
`;

export interface ChoiceLayoutOptions {
  /** The choice interaction's container (gets cutie-choice-interaction--stacked) */
  container: HTMLElement;
  /** The group holding the option boxes */
  group: HTMLElement;
  styleManager?: StyleManager;
  /** N columns at most, and the order */
  stacking: { columns: number; order: 'row' | 'col' };
  /** The number of options */
  count: number;
}

export function applyChoiceLayout(options: ChoiceLayoutOptions): void {
  const { order } = options.stacking;
  // Never more columns than options
  const columns = Math.min(options.stacking.columns, options.count);
  // A row-order grid depends only on its column count; a column-order grid's
  // rows depend on the number of options too
  const key = order === 'row'
    ? `cutie-choice-stack--row-${columns}`
    : `cutie-choice-stack--col-${columns}-${options.count}`;
  options.container.classList.add('cutie-choice-interaction--stacked');
  options.group.classList.add('cutie-simple-choice-group--stacked', key);
  options.styleManager?.addStyle(STACKED_STYLE_ID, STACKED_STYLES);
  options.styleManager?.addStyle(key, stackStyles(key, columns, order, options.count));
}

/** The content width that fits c columns of MIN_COLUMN_EM and their gaps */
const fits = (c: number): string => `${Math.round((c * MIN_COLUMN_EM + (c - 1) * CHOICE_GAP_EM) * 1000) / 1000}em`;

/**
 * The column count for each step up from one column, the c-th from the
 * content's width (CONTENT_CONTAINER) that fits c columns, with each step's rows. A vertical
 * stack fills each column down, ceil(n / c) rows, before the next, and only
 * uses the columns those rows need (6 options in 4 columns of 2 rows take
 * 3), so a step that adds no used column is left out. Rows stretch to their
 * tallest box.
 */
function steps(columns: number, order: 'row' | 'col', count: number): { tracks: number; rows: number }[] {
  const result: { tracks: number; rows: number }[] = [];
  let previous = 1;
  for (let c = 2; c <= columns; c++) {
    const rows = Math.ceil(count / c);
    const tracks = order === 'col' ? Math.ceil(count / rows) : c;
    if (tracks === previous) continue;
    result.push({ tracks, rows });
    previous = tracks;
  }
  return result;
}

/**
 * One column by default, then a container query for each step, on the space
 * the content has (the item, or its layout column: CONTENT_CONTAINER). In a
 * table cell or a flex row the columns follow that space, not the cell's (see
 * docs/outstanding-client-issues.md).
 */
export function stackStyles(key: string, columns: number, order: 'row' | 'col', count: number): string {
  const rules = [`
  .cutie-choice-interaction .${key} {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
  }
`];
  for (const { tracks, rows } of steps(columns, order, count)) {
    const flow = order === 'col'
      ? `
      grid-auto-flow: column;
      grid-template-rows: repeat(${rows}, auto);`
      : '';
    rules.push(`
  @container ${CONTENT_CONTAINER} (width >= ${fits(tracks)}) {
    .cutie-choice-interaction .${key} {
      grid-template-columns: repeat(${tracks}, minmax(0, 1fr));${flow}
    }
  }
`);
  }
  return rules.join('');
}
