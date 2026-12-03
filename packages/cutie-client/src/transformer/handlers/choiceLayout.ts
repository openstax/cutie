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
/** The gap between options (the group's own gap) */
const GAP_EM = 0.5;

export interface ChoiceLayoutOptions {
  /** The choice interaction's container (the query container) */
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
  const { columns, order } = options.stacking;
  const key = `cutie-choice-stack--${order}-${columns}-${options.count}`;
  options.container.classList.add('cutie-choice-interaction--stacked');
  options.group.classList.add('cutie-simple-choice-group--stacked', key);
  options.styleManager?.addStyle(key, stackStyles(key, columns, order, options.count));
}

/**
 * Up to N columns, the c-th from the interaction's width that fits c columns
 * of MIN_COLUMN_EM and their gaps; a vertical stack fills each column down,
 * ceil(n / c) rows, before the next. Rows stretch to their tallest box.
 */
export function stackStyles(key: string, columns: number, order: 'row' | 'col', count: number): string {
  const rules = [`
  .cutie-choice-interaction .${key} {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
  }
`];
  const fits = (c: number): string => `${Math.round((c * MIN_COLUMN_EM + (c - 1) * GAP_EM) * 1000) / 1000}em`;
  for (let c = 2; c <= columns; c++) {
    const flow = order === 'col'
      ? `
      grid-auto-flow: column;
      grid-template-rows: repeat(${Math.ceil(count / c)}, auto);`
      : '';
    rules.push(`
  @container cutie-choice-interaction (width >= ${fits(c)}) {
    .cutie-choice-interaction .${key} {
      grid-template-columns: repeat(${c}, minmax(0, 1fr));${flow}
    }
  }
`);
  }
  return rules.join('');
}
