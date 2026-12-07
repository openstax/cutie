// cspell:ignore subgrid
import { CONTENT_CONTAINER } from '../../../styles/breakpoints.js';

/*
 * The room the side-by-side layouts need, in rem so the container query
 * breakpoints are plain numbers. A layout stacks once it would squeeze a
 * column or bank below its minimum width.
 */
const COLUMN_MIN_WIDTH_REM = 15;
const COLUMN_GAP_REM = 2;
const BANK_MIN_WIDTH_REM = 11;
/** A bank narrower than two columns' minimum width stacks its sources one per row */
const BANK_STACK_MAX_WIDTH_REM = 2 * COLUMN_MIN_WIDTH_REM;
const BANK_CONTAINER = 'cutie-match-bank';
/** The share of the row a shared bank beside the columns takes */
const SIDE_BANK_SHARE = 0.3;
const SIDE_GAP_REM = 1;

const rem = (width: number) => `${Number(width.toFixed(3))}rem`;

/** Per-column banks beside their targets: a bank and a target per row, whatever the column count */
const COLUMN_BANKS_SIDE_MIN_WIDTH = rem(BANK_MIN_WIDTH_REM + SIDE_GAP_REM + COLUMN_MIN_WIDTH_REM);

export const MATCH_INTERACTION_STYLES = `
  .cutie-match-interaction {
    margin: 1em 0;
  }

  .cutie-match-interaction .cutie-prompt {
    font-weight: 600;
    margin-bottom: 0.75em;
    color: var(--cutie-text);
  }

  /*
   * A source's content is centered in its box both ways, wherever its bank
   * sits, as it is in a slot it's placed in (a box stretched to its row's
   * height keeps its label in the middle). A word too long for the box
   * breaks rather than spilling out of it (centered, it would spill both ways).
   * Sources follow the word bank convention (as gap-match's words do): a grey
   * border, and a 4px primary border on the one picked up (2px less padding
   * keeps its size), so the pick shows by its edge, not a fill.
   */
  .cutie-match-choice {
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    text-align: center;
    overflow-wrap: anywhere;
    padding: 0.5em 0.75em;
    border: 2px solid var(--cutie-border);
    border-radius: 4px;
    background-color: var(--cutie-bg);
    color: var(--cutie-text);
    font-weight: 600;
    cursor: pointer;
    transition: transform 0.1s, box-shadow 0.2s, border-color 0.2s, background-color 0.2s;
  }

  .cutie-match-choice:hover {
    background-color: var(--cutie-bg-alt);
  }

  .cutie-match-choice:focus {
    outline: var(--cutie-focus-ring);
    outline-offset: var(--cutie-focus-ring-offset);
  }

  .cutie-match-choice--selected {
    border-color: var(--cutie-primary);
    border-width: 4px;
    padding: calc(0.5em - 2px) calc(0.75em - 2px);
  }

  .cutie-match-choice--dragging {
    opacity: 0.5;
    cursor: grabbing;
  }

  .cutie-match-choice--exhausted {
    opacity: 0.5;
    cursor: not-allowed;
    background-color: var(--cutie-bg-alt);
    border-color: var(--cutie-border);
  }

  .cutie-match-choice--exhausted:hover {
    background-color: var(--cutie-bg-alt);
    border-color: var(--cutie-border);
  }

  .cutie-match-choice[aria-disabled="true"] {
    opacity: 0.6;
    cursor: not-allowed;
    background-color: var(--cutie-bg-alt);
  }

  .cutie-match-choice-label {
    font-weight: 600;
  }

  /*
   * Disabled (and once finished), the source bank is quiet: reference, not
   * something to act on. Every source muted alike (no used/unused
   * distinction), normal weight.
   */
  .cutie-match-interaction--disabled .cutie-match-choice,
  .cutie-match-interaction--disabled .cutie-match-choice:hover,
  .cutie-match-interaction--disabled .cutie-match-choice:is(.cutie-match-choice--exhausted, [aria-disabled="true"]) {
    border-color: var(--cutie-text-muted);
    background-color: var(--cutie-bg);
    color: var(--cutie-text-muted);
    opacity: 1;
    cursor: default;
  }

  .cutie-match-interaction--disabled .cutie-match-choice .cutie-match-choice-label {
    font-weight: 400;
  }

  .cutie-match-interaction--disabled .cutie-match-choice:focus {
    outline: none;
  }

  /*
   * Sources sit in word banks and each target is a column: a header over its
   * slots. The banks come before the targets in the DOM (choices before
   * targets, as the QTI vocabulary asks for assistive technology); the
   * interaction's qti-choices-* class only changes visual placement, so
   * screen-reader order stays stable.
   */
  /*
   * Stacked by default; the columns stand side by side, all of them or none,
   * while there is room (see matchColumnStyles).
   */
  /*
   * The rows a column takes are the rows it has content for, so no empty row
   * (and no gap around one) is ever laid out: a target area of a header and
   * its slots, plus a key row once some column has a key (the sources it is
   * missing, once answers are shown). When each column has its own bank, the
   * header moves over the bank: a source area of the header and the bank,
   * and a target area of the slots. The key row comes after the slots, so
   * adding it never moves a slot.
   */
  .cutie-match-columns {
    --cutie-match-source-rows: 0;
    --cutie-match-target-rows: 2;
    --cutie-match-key-rows: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 1.5em ${COLUMN_GAP_REM}rem;
    /* A grid stretched to a side bank's height keeps its rows at their content's height */
    align-content: start;
  }

  .cutie-match-columns:has(.cutie-match-key) {
    --cutie-match-key-rows: 1;
  }

  .cutie-match-interaction--column-banks .cutie-match-columns {
    --cutie-match-source-rows: 2;
    --cutie-match-target-rows: 1;
  }

  /*
   * Each column, and each area within it, spans its rows of the shared grid
   * and adopts them as a subgrid, so the columns line up row by row whatever
   * each holds: every bank is as tall as the tallest, the headers and the
   * first slots sit level across the row, and a key starts level under every
   * column's slots. The areas are placed in turn (the source area first by
   * default; see qti-choices-* below), never at numbered rows.
   */
  :is(.cutie-match-column, .cutie-match-source, .cutie-match-target) {
    display: grid;
    grid-template-rows: subgrid;
    row-gap: 0;
  }

  .cutie-match-column {
    grid-row: span calc(var(--cutie-match-source-rows) + var(--cutie-match-target-rows) + var(--cutie-match-key-rows));
    text-align: center;
  }

  /* The source area: a column's own bank, under its header */
  .cutie-match-source {
    grid-row: span var(--cutie-match-source-rows);
  }

  /*
   * The target area: its header when it has no bank of its own, its slots,
   * then the key once there is one. It sets the slot box padding the slots
   * and key boxes share.
   */
  .cutie-match-target {
    --cutie-match-slot-padding-block: 0.5em;
    --cutie-match-slot-padding-inline: 0.75em;
    grid-row: span calc(var(--cutie-match-target-rows) + var(--cutie-match-key-rows));
  }

  /*
   * The target is a plain HEADER, not a drop box: the slots are the only drop
   * targets. It labels the column, or the column's own bank, over it.
   */
  .cutie-match-target-header {
    align-self: end;
    padding: 0.25em 0.5em 0.5em;
    margin-bottom: 0.5em;
    font-weight: 700;
    color: var(--cutie-text);
  }

  /*
   * Slots. A column pre-allocates one slot per unit of its match-min and grows
   * one empty slot at a time while it has capacity left. Slots are the drop
   * targets; dropping onto a filled slot replaces its occupant.
   */
  /*
   * The slot padding (set on the target area) is a slot's padding inside a
   * 4px border (a filled slot's, as a chosen option box's); a slot with a 2px
   * border (empty, a drop target, a key box) adds the 2px back, so every slot
   * in a row is the same size
   */
  .cutie-match-slots {
    display: flex;
    flex-direction: column;
    gap: 0.5em;
  }

  /*
   * qti-valign-* on a target (passed through to its target area) aligns its
   * slots within the slot row the columns share, as vertical-align does a
   * table cell's content: a column with fewer slots than its neighbors sits at
   * their top (the default), middle, or bottom. The headers stay level
   * across the columns. It follows the row's live height, so a
   * neighbor's slot that grows (a "Correct answer" line once answers are
   * shown) moves it with the row.
   */
  .cutie-match-target.qti-valign-middle .cutie-match-slots {
    justify-content: center;
  }

  .cutie-match-target.qti-valign-bottom .cutie-match-slots {
    justify-content: flex-end;
  }

  /*
   * The placeholder and a placed source share the slot's one cell (the
   * placeholder only hidden once filled), so a slot is as tall as the taller
   * of the two and filling it never changes its height, however its
   * placeholder wraps.
   */
  .cutie-match-slot {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    place-items: center;
    /* A placed source's long word breaks within the slot, as in its bank */
    overflow-wrap: anywhere;
    min-height: 2.5em;
    padding: calc(var(--cutie-match-slot-padding-block) + 2px) calc(var(--cutie-match-slot-padding-inline) + 2px);
    border: 2px solid var(--cutie-border);
    border-radius: 4px;
    background-color: var(--cutie-bg);
    box-sizing: border-box;
    cursor: pointer;
    transition: border-color 0.2s, background-color 0.2s, transform 0.1s;
  }

  .cutie-match-slot:focus-visible {
    outline: 3px solid var(--cutie-primary);
    outline-offset: 2px;
  }

  /* An inert slot (empty with nothing in hand, or the interaction disabled) offers nothing to do. */
  .cutie-match-slot[aria-disabled="true"] {
    cursor: default;
  }

  .cutie-match-slot:not([aria-disabled="true"]):hover {
    border-color: var(--cutie-primary);
    background-color: var(--cutie-bg-alt);
  }

  /*
   * Filled slots read as a pill holding the placed source, with an option
   * box's selected border (4px primary) in every state; 2px less padding
   * keeps the slot's size, so its text doesn't move when it fills.
   */
  .cutie-match-slot--filled {
    border-color: var(--cutie-primary);
    border-width: 4px;
    padding: var(--cutie-match-slot-padding-block) var(--cutie-match-slot-padding-inline);
    cursor: grab;
    font-weight: 600;
  }

  /*
   * Selection states must follow --filled: 2px dashed while the slot can take
   * the current selection (filled or not, with an empty slot's padding, so
   * its size holds), shaded while its source is picked up.
   */
  .cutie-match-slot--drop-target {
    border-width: 2px;
    border-style: dashed;
    border-color: var(--cutie-primary);
    padding: calc(var(--cutie-match-slot-padding-block) + 2px) calc(var(--cutie-match-slot-padding-inline) + 2px);
  }

  .cutie-match-slot--selected {
    background-color: var(--cutie-bg-alt);
  }

  .cutie-match-slot--drag-over {
    border-color: var(--cutie-primary);
    background-color: var(--cutie-bg-alt);
    transform: scale(1.02);
  }

  .cutie-match-slot--dragging {
    opacity: 0.5;
    cursor: grabbing;
  }

  /*
   * An empty slot's placeholder: its column's header when the header labels
   * the column's bank (see createColumn), in muted text (the theme holds it
   * to 4.5:1 on both backgrounds a slot takes); otherwise a blank line, which
   * holds the slot's height. Italic and regular weight, against a placed
   * source's bold upright text, so it never reads as one by color alone
   * (every drop target, filled or not, has the same dashed edge).
   */
  .cutie-match-slot > :is(.cutie-match-slot-placeholder, .cutie-match-slot-content) {
    grid-area: 1 / 1;
  }

  .cutie-match-slot-placeholder {
    color: var(--cutie-text-muted);
    font-weight: 400;
    font-style: italic;
  }

  /* The filled class alone decides which of the two shows */
  .cutie-match-slot--filled .cutie-match-slot-placeholder {
    visibility: hidden;
  }

  .cutie-match-slot:not(.cutie-match-slot--filled) > .cutie-match-slot-content {
    display: none;
  }

  /* Forced colors drop the muted color; map it to the system's muted text color */
  @media (forced-colors: active) {
    .cutie-match-slot-placeholder {
      color: GrayText;
    }
  }

  .cutie-match-slot-placeholder:empty::before {
    content: '\\00a0';
  }

  /* Slots are inert once the interaction is disabled; a placed answer stays readable. */
  .cutie-match-interaction--disabled .cutie-match-slot {
    cursor: default;
  }


  /* Source bank: a bordered tray above its target(s) by default (qti-choices-top). */
  .cutie-match-bank {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5em;
    justify-content: center;
    padding: 0.75em;
    margin-bottom: 1em;
    border: 2px solid var(--cutie-border);
    border-radius: 4px;
    background-color: var(--cutie-bg-alt);
    box-sizing: border-box;
    /* Banks stretch to the tallest in the row; keep the sources at the top. */
    align-content: flex-start;
    /* Its sources stack full width when it is narrow (see below) */
    container: ${BANK_CONTAINER} / inline-size;
  }

  /*
   * Every bank lays its sources out the same way, by its width alone: a
   * narrow bank (a per-column bank, or a shared bank beside the columns)
   * stacks them one per row at its full width, so they read as a list instead
   * of a ragged wrap of differently sized boxes; a wide bank (including a side
   * bank moved above the columns for want of room) wraps them side by side.
   */
  @container ${BANK_CONTAINER} (width < ${rem(BANK_STACK_MAX_WIDTH_REM)}) {
    .cutie-match-choice {
      width: 100%;
      box-sizing: border-box;
    }
  }

  /*
   * Word bank highlighted as a return target while moving a placed source. Must
   * follow the base bank rule, whose border and background it overrides.
   */
  .cutie-match-bank--drop-target,
  .cutie-match-bank--drag-over {
    border-color: var(--cutie-primary);
    background-color: var(--cutie-bg);
  }

  /*
   * Shared bank: one bank for every source, placed against the whole row of
   * columns by qti-choices-*.
   */
  .cutie-match-body {
    display: flex;
    flex-direction: column;
    gap: ${SIDE_GAP_REM}rem;
  }

  .cutie-match-body > .cutie-match-bank {
    margin: 0;
  }

  .cutie-match-body > .cutie-match-columns {
    flex: 1;
  }

  .cutie-match-interaction--shared-bank.qti-choices-bottom .cutie-match-body {
    flex-direction: column-reverse;
  }

  .cutie-match-interaction--shared-bank.qti-choices-left .cutie-match-body {
    flex-direction: row;
  }

  .cutie-match-interaction--shared-bank.qti-choices-right .cutie-match-body {
    flex-direction: row-reverse;
  }

  /* A shared bank beside the columns is a bank like any other, at its share of the row */
  .cutie-match-interaction--shared-bank.qti-choices-left .cutie-match-body > .cutie-match-bank,
  .cutie-match-interaction--shared-bank.qti-choices-right .cutie-match-body > .cutie-match-bank {
    flex: 0 1 ${SIDE_BANK_SHARE * 100}%;
    min-width: ${BANK_MIN_WIDTH_REM}rem;
  }

  /* Per-column banks, qti-choices-bottom: each source area is placed after its target area */
  .cutie-match-interaction--column-banks.qti-choices-bottom .cutie-match-source {
    order: 1;
    margin-top: 1em;
  }

  .cutie-match-interaction--column-banks.qti-choices-bottom .cutie-match-bank {
    margin-bottom: 0;
  }

  /*
   * Per-column banks, qti-choices-left / -right: the source areas stack in
   * one track and the targets in the other (the first match set beside the
   * second). The columns stack as rows that adopt both tracks, so every bank
   * and every target gets the same width. Each source area spans a header row
   * and a bank row, and its target area takes the bank row, so the slots
   * start level with their bank. The rows sit further apart than a bank from
   * its target, so each bank reads as paired with its target, not grouped
   * with the other banks. Each column is a row of its own, so its target area
   * shares no rows with another column's: it lays out its slots and key at
   * their own heights from the top, however tall the bank beside it, and its
   * key adds below its slots.
   */
  .cutie-match-interaction--column-banks.qti-choices-left .cutie-match-columns,
  .cutie-match-interaction--column-banks.qti-choices-right .cutie-match-columns {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 2.5em ${SIDE_GAP_REM}rem;
  }

  .cutie-match-interaction--column-banks.qti-choices-left .cutie-match-column,
  .cutie-match-interaction--column-banks.qti-choices-right .cutie-match-column {
    grid-column: 1 / -1;
    grid-row: auto;
    grid-template-columns: subgrid;
    grid-template-rows: none;
  }

  /* The target area takes the source area's last row: its bank's */
  .cutie-match-interaction--column-banks.qti-choices-left .cutie-match-target,
  .cutie-match-interaction--column-banks.qti-choices-right .cutie-match-target {
    grid-row: var(--cutie-match-source-rows);
  }

  .cutie-match-interaction--column-banks.qti-choices-left .cutie-match-bank,
  .cutie-match-interaction--column-banks.qti-choices-right .cutie-match-bank {
    margin-bottom: 0;
  }

  .cutie-match-interaction--column-banks.qti-choices-left .cutie-match-target,
  .cutie-match-interaction--column-banks.qti-choices-right .cutie-match-target {
    grid-template-rows: none;
    align-content: start;
  }

  .cutie-match-interaction--column-banks.qti-choices-left .cutie-match-source,
  .cutie-match-interaction--column-banks.qti-choices-right .cutie-match-target {
    grid-column: 1;
  }

  .cutie-match-interaction--column-banks.qti-choices-right .cutie-match-source,
  .cutie-match-interaction--column-banks.qti-choices-left .cutie-match-target {
    grid-column: 2;
  }

  /* Per-column banks beside their targets: without room for both, each bank goes above its target. */
  @container ${CONTENT_CONTAINER} (width < ${COLUMN_BANKS_SIDE_MIN_WIDTH}) {
    .cutie-match-interaction--column-banks.qti-choices-left .cutie-match-columns,
    .cutie-match-interaction--column-banks.qti-choices-right .cutie-match-columns {
      grid-template-columns: 1fr;
    }

    /* The source area, then the target area, each in turn in the one track */
    .cutie-match-interaction--column-banks.qti-choices-left :is(.cutie-match-source, .cutie-match-target),
    .cutie-match-interaction--column-banks.qti-choices-right :is(.cutie-match-source, .cutie-match-target) {
      grid-column: 1;
    }

    .cutie-match-interaction--column-banks.qti-choices-left .cutie-match-target,
    .cutie-match-interaction--column-banks.qti-choices-right .cutie-match-target {
      grid-row: auto;
    }

    .cutie-match-interaction--column-banks.qti-choices-left .cutie-match-bank,
    .cutie-match-interaction--column-banks.qti-choices-right .cutie-match-bank {
      margin-bottom: 1em;
    }
  }

  /*
   * Answers shown, aligned with the option boxes: a mark sits inside its
   * slot's border, at the bottom, centered like the slot's text, under it
   * (the box is narrow, so the label takes its own line). It's first in the
   * markup, so it's read before the slot's value. A placed source the key
   * gives full credit says "Correct answer", as an option box does. Then, set apart from the learner's
   * slots, each source the column is missing, in a box with a slot's padding
   * and 2px grey edge (never another placed answer), holding its
   * value and, in the same place, "Correct answer" (see drawKey).
   */
  .cutie-match-slot-pair {
    position: relative;
    display: flex;
    flex-direction: column;
  }

  /* Room for the mark's line (1.5em) under the slot's text */
  .cutie-match-slot-pair > .cutie-match-slot {
    padding-bottom: calc(var(--cutie-match-slot-padding-block) + 2px + 1.5em);
  }

  .cutie-match-slot-pair > .cutie-match-slot--filled {
    padding-bottom: calc(var(--cutie-match-slot-padding-block) + 1.5em);
  }

  .cutie-match-slot-pair > .cutie-answer-mark {
    position: absolute;
    inset-block-end: calc(var(--cutie-match-slot-padding-block) + 4px);
    inset-inline: calc(var(--cutie-match-slot-padding-inline) + 4px);
    margin: 0;
    line-height: 1.5;
    text-align: center;
    pointer-events: none;
  }

  /* At the option box label's size, as the slot is styled like an option box */
  :is(.cutie-match-slots, .cutie-match-key) .cutie-answer-tag--key {
    font-size: 1em;
    line-height: 1.5;
  }

  /* The key: the sources the column is missing, set apart under its slots */
  .cutie-match-key {
    display: flex;
    flex-direction: column;
    gap: 0.5em;
    margin-top: 1em;
  }

  .cutie-match-key > .cutie-answer-mark--keyed {
    margin-top: 0;
  }

  .cutie-match-key > .cutie-answer-mark .cutie-answer-keyed {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    max-width: none;
    min-height: 2.5em;
    /* A slot's 2px edge (solid grey, as on a missed option box), its padding as an empty slot's */
    padding: calc(var(--cutie-match-slot-padding-block) + 2px) calc(var(--cutie-match-slot-padding-inline) + 2px);
    border-width: 2px;
    box-sizing: border-box;
    border-radius: 4px;
    line-height: inherit;
  }

  /* The lead (the comma read before the label) takes no line of its own */
  .cutie-match-key > .cutie-answer-mark .cutie-answer-keyed > .cutie-answer-lead {
    font-size: 0;
    line-height: 0;
  }

  /* The label (first in the markup) drawn under the value, centered, as in a learner's slot */
  .cutie-match-key > .cutie-answer-mark .cutie-answer-keyed > .cutie-answer-tag {
    order: 1;
    align-self: center;
  }

  .cutie-match-key > .cutie-answer-mark .cutie-answer-value {
    text-align: center;
    font-weight: 400;
  }

  /*
   * Tabular layout (qti-match-tabular): a row per source, a column per target,
   * and an input in each cell. A table wider than the item scrolls within it.
   */
  /*
   * A table wider than its column scrolls. Its frame draws a shadow over the
   * cells at an edge with more to scroll to (see makeScrollable), so a
   * clipped column reads as scrollable whatever the cells' fills.
   */
  .cutie-match-table-scroll {
    max-width: 100%;
    overflow-x: auto;
  }

  .cutie-match-table-frame {
    position: relative;
  }

  .cutie-match-table-frame::before,
  .cutie-match-table-frame::after {
    content: '';
    position: absolute;
    inset-block: 0;
    width: 1em;
    pointer-events: none;
    opacity: 0;
    transition: opacity 0.15s;
  }

  .cutie-match-table-frame::before {
    inset-inline-start: 0;
    background: linear-gradient(to right, color-mix(in srgb, var(--cutie-text) 35%, transparent), transparent);
  }

  .cutie-match-table-frame::after {
    inset-inline-end: 0;
    background: linear-gradient(to left, color-mix(in srgb, var(--cutie-text) 35%, transparent), transparent);
  }

  .cutie-match-table-frame[data-cutie-more-start]::before,
  .cutie-match-table-frame[data-cutie-more-end]::after {
    opacity: 1;
  }

  .cutie-match-table-scroll:focus-visible {
    outline: var(--cutie-focus-ring);
    outline-offset: var(--cutie-focus-ring-offset);
  }

  .cutie-match-table {
    --cutie-match-cell-padding: 0.5em 0.75em;
    border-collapse: collapse;
    color: var(--cutie-text);
  }

  .cutie-match-table th,
  .cutie-match-table td {
    padding: var(--cutie-match-cell-padding);
    border: 1px solid var(--cutie-border);
    vertical-align: middle;
  }

  .cutie-match-table thead th {
    background-color: var(--cutie-bg-alt);
    font-weight: 700;
    text-align: center;
  }

  /* The empty top-left cell, without data-first-column-header, has no box. */
  .cutie-match-table thead td {
    border-top-color: transparent;
    border-left-color: transparent;
  }

  /* The row headers, and the data-first-column-header over them */
  .cutie-match-table tbody th,
  .cutie-match-table thead .cutie-match-table-corner {
    text-align: start;
  }

  .cutie-match-table tbody th {
    font-weight: 600;
  }

  /* The cell's label carries its padding, so the whole cell is clickable. */
  .cutie-match-table tbody td {
    padding: 0;
  }

  .cutie-match-table tbody td:has(input:enabled:not([aria-disabled="true"])):hover {
    background-color: var(--cutie-bg-alt);
  }

  .cutie-match-cell {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: var(--cutie-match-cell-padding);
    cursor: pointer;
  }

  .cutie-match-cell input {
    width: 1.25em;
    height: 1.25em;
    margin: 0;
    accent-color: var(--cutie-primary);
    cursor: pointer;
  }

  .cutie-match-cell input:focus-visible {
    outline: var(--cutie-focus-ring);
    outline-offset: var(--cutie-focus-ring-offset);
  }

  /*
   * A cell the association rules exclude (aria-disabled, still focusable), as
   * opposed to every cell of a disabled interaction (natively disabled).
   */
  .cutie-match-cell:has(input[aria-disabled="true"]),
  .cutie-match-cell input[aria-disabled="true"] {
    cursor: not-allowed;
  }

  .cutie-match-cell input[aria-disabled="true"] {
    opacity: 0.4;
  }

  .cutie-match-interaction--disabled .cutie-match-cell,
  .cutie-match-interaction--disabled .cutie-match-cell input {
    cursor: default;
  }

  /*
   * Read only (the response is final): inputs stay enabled and focusable,
   * aria-disabled, so the checked glyph keeps its color
   */
  .cutie-match-interaction--readonly .cutie-match-cell,
  .cutie-match-interaction--readonly .cutie-match-cell input {
    cursor: default;
  }

  .cutie-match-interaction--readonly .cutie-match-cell input[aria-disabled="true"] {
    opacity: 1;
  }

  /*
   * An evaluated table: a cell's mark (see markAnswer) under its input, and
   * nothing drawn on the cell. Every input in a row sits at the same height,
   * so a mark under one never pushes the others.
   */
  .cutie-match-table--evaluated tbody :is(td, th) {
    vertical-align: top;
  }

  /* Its row header lines up with the inputs (the cells' labels carry the same top padding) */
  .cutie-match-table--evaluated tbody th {
    padding-top: 0.5em;
  }

  .cutie-match-table td > .cutie-answer-mark {
    margin: -0.25em 0.9rem 0.5em;
  }

  /*
   * qti-header-hidden: the column headers are hidden visually, but still name
   * each cell's input for assistive technology.
   */
  .qti-header-hidden .cutie-match-table thead th,
  .qti-header-hidden .cutie-match-table thead td {
    position: relative;
    padding: 0;
    border: 0;
  }

  .qti-header-hidden .cutie-match-table thead .cutie-match-table-header-content {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
`;

/** Style id of the column layout for interactions with this many columns */
export const matchColumnStylesId = (count: number) => `cutie-match-interaction-columns-${count}`;

/**
 * The column layout of interactions with this many target columns, selected by
 * data-match-columns on the interaction. The columns stand side by side while
 * every one gets its minimum width, and stack otherwise, so they never wrap
 * part way. A shared bank beside the columns (qti-choices-left / -right) also
 * needs its own share of the row, and moves above the columns without it.
 *
 * The columns rule is wrapped in :where() so it stays below the per-column
 * bank side layout, whose columns are rows whatever the count.
 */
export function matchColumnStyles(count: number): string {
  const columnsWidth = count * COLUMN_MIN_WIDTH_REM + (count - 1) * COLUMN_GAP_REM;
  // The bank takes its share of the row, but never less than its minimum
  const besideWidth = Math.max(
    columnsWidth + SIDE_GAP_REM + BANK_MIN_WIDTH_REM,
    (columnsWidth + SIDE_GAP_REM) / (1 - SIDE_BANK_SHARE)
  );
  const interaction = `.cutie-match-interaction[data-match-columns="${count}"]`;
  const sharedBeside = ['left', 'right']
    .map((side) => `.cutie-match-interaction--shared-bank.qti-choices-${side}[data-match-columns="${count}"] .cutie-match-body`)
    .join(',\n    ');

  return `
  :where(${interaction}) .cutie-match-columns {
    grid-template-columns: repeat(${count}, minmax(0, 1fr));
  }

  @container ${CONTENT_CONTAINER} (width < ${rem(columnsWidth)}) {
    :where(${interaction}) .cutie-match-columns {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  @container ${CONTENT_CONTAINER} (width < ${rem(besideWidth)}) {
    ${sharedBeside} {
      flex-direction: column;
    }
  }
`;
}
