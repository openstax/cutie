/**
 * Drag and drop utilities for interactive elements.
 */

/**
 * Highlight valid drop targets.
 * @param elements Elements to potentially highlight
 * @param highlightClass CSS class to add for highlighting
 * @param isValid Optional predicate to determine which elements to highlight
 */
export function highlightDropTargets(
  elements: Iterable<HTMLElement>,
  highlightClass: string,
  isValid?: (el: HTMLElement) => boolean
): void {
  for (const element of elements) {
    if (!isValid || isValid(element)) {
      element.classList.add(highlightClass);
    }
  }
}

/**
 * Clear drop target highlights from elements.
 * @param elements Elements to clear highlights from
 * @param highlightClass CSS class to remove
 */
export function clearDropTargetHighlights(
  elements: Iterable<HTMLElement>,
  highlightClass: string
): void {
  for (const element of elements) {
    element.classList.remove(highlightClass);
  }
}

/** Drag data type only cutie uses; no native drop target (text field, editable area, page) accepts it. */
export const CUTIE_DRAG_TYPE = 'application/x-cutie-drag';

/**
 * Start one of our own drags. Drops read the drag the controller tracks, not
 * this data. The data only starts the drag (older Firefox cancels a drag with
 * none), and it's a type no native target accepts, so dropping outside our
 * targets does nothing. Clears the string data the browser adds first (such
 * as the URL of an inner img or link, or the element as HTML). A dragstart
 * that refuses the drag must call preventDefault() rather than return early,
 * or the browser starts a native drag with its default data.
 */
export function startOwnDrag(e: DragEvent): void {
  const dt = e.dataTransfer;
  if (!dt) return;
  dt.clearData();
  dt.setData(CUTIE_DRAG_TYPE, '1');
}
