import { addAriaDescribedBy, createPunctuation, removeAriaDescribedBy } from '../../../utils/aria.js';
import {
  announce,
  clearDropTargetHighlights,
  focusNext,
  focusPrev,
  highlightDropTargets,
  reportResponseChanges,
  updateRovingTabindex,
} from '../../../utils/index.js';
import type { TransformContext } from '../../types.js';
import { type MatchGroupMember, matchGroupsAllow } from '../matchGroup.js';

/**
 * Controller for managing gap match interaction state and behavior.
 * Handles all drag/drop and keyboard interactions.
 */
export class GapMatchController {
  responseIdentifier: string;
  selectedChoice: string | null = null;
  selectedFromGap: string | null = null; // Track which gap the selection came from
  private drag: { choiceId: string; fromGapId: string | null } | null = null; // The choice being dragged (native DnD), and the gap it came from
  gapAssignments = new Map<string, string>(); // gap-id -> choice-id
  choiceUseCounts = new Map<string, number>();
  choiceMaxCounts = new Map<string, number>();
  choiceContents = new Map<string, string>();
  choiceElements = new Map<string, HTMLElement>();
  gapElements = new Map<string, HTMLElement>();
  private readOnly = false;
  choiceBanks: HTMLElement[];
  private context: TransformContext;
  container: HTMLElement;
  private enabled = true;
  private choiceMembers = new Map<string, MatchGroupMember>(); // choice-id -> its match-group (gap ids it may fill)
  private gapMembers = new Map<string, MatchGroupMember>(); // gap-id -> its match-group (choice ids it accepts)
  private documentClickHandler: (e: MouseEvent) => void;
  private maxAssociations: number;
  /** How to move a filled gap's choice, describing it while enabled */
  private instruction: HTMLElement;

  constructor(
    responseIdentifier: string,
    choiceBanks: HTMLElement[],
    context: TransformContext,
    container: HTMLElement,
    maxAssociations: number = 0
  ) {
    this.responseIdentifier = responseIdentifier;
    this.choiceBanks = choiceBanks;
    this.context = context;
    this.container = container;
    this.maxAssociations = maxAssociations;

    this.instruction = document.createElement('span');
    this.instruction.id = context.ids.id('gap-instruction', responseIdentifier);
    this.instruction.hidden = true;
    this.instruction.textContent = 'Press Enter to pick up, or Backspace to remove.';
    container.appendChild(this.instruction);

    // Wire up the choice banks as drop targets for returning choices
    this.wireChoiceBankEvents();

    // Wire up document click to deselect when clicking outside valid targets
    this.documentClickHandler = (e: MouseEvent) => {
      if (!this.enabled || !this.selectedChoice) return;

      const target = e.target as HTMLElement;

      // Check if click is on a valid target (choice, gap, or a choice bank)
      const isChoice = target.closest('.cutie-gap-text');
      const isGap = target.closest('.cutie-gap');
      const isChoiceBank = this.choiceBanks.some((bank) => bank.contains(target));

      // If click is outside all valid targets, deselect
      if (!isChoice && !isGap && !isChoiceBank) {
        this.clearSelection();
      }
    };
    document.addEventListener('click', this.documentClickHandler);
    this.context.onCleanup?.(() => {
      document.removeEventListener('click', this.documentClickHandler);
    });
  }

  /**
   * The bank hosting a choice's button (its home word bank)
   */
  private bankFor(choiceId: string): HTMLElement | null {
    const element = this.choiceElements.get(choiceId);
    if (!element) return null;
    return this.choiceBanks.find((bank) => bank.contains(element)) ?? null;
  }

  /**
   * The ordered choices that share a bank with choiceId — the roving group for
   * arrow-key navigation. Each bank is its own listbox, so arrow
   * keys stay within one bank while Tab moves between banks.
   */
  private bankChoices(choiceId: string): Map<string, HTMLElement> {
    const bank = this.bankFor(choiceId);
    if (!bank) return this.choiceElements;
    const scoped = new Map<string, HTMLElement>();
    for (const [id, element] of this.choiceElements) {
      if (bank.contains(element)) scoped.set(id, element);
    }
    return scoped;
  }

  /**
   * Seed roving tabindex so the first choice in each bank is tabbable
   * (tabindex="0") and the rest are not. Tab then moves between the banks while
   * arrow keys move within a bank.
   */
  initRovingTabindex(): void {
    const seenBanks = new Set<HTMLElement | null>();
    for (const element of this.choiceElements.values()) {
      const bank = this.choiceBanks.find((b) => b.contains(element)) ?? null;
      const isFirstInBank = !seenBanks.has(bank);
      seenBanks.add(bank);
      element.setAttribute('tabindex', isFirstInBank ? '0' : '-1');
    }
  }

  /**
   * Wire up each choice bank to accept drops (return to word bank)
   */
  private wireChoiceBankEvents(): void {
    for (const bank of this.choiceBanks) {
      bank.addEventListener('dragover', (e) => {
        if (!this.enabled) return;
        // Only accept drops from filled gaps
        e.preventDefault();
        bank.classList.add('cutie-gap-match-choices--drag-over');
      });

      bank.addEventListener('dragleave', (e) => {
        // Only remove class if we're actually leaving the bank
        if (!bank.contains(e.relatedTarget as Node)) {
          bank.classList.remove('cutie-gap-match-choices--drag-over');
        }
      });

      bank.addEventListener('drop', this.reportingEdits((e: DragEvent) => {
        if (!this.enabled) return;
        e.preventDefault();
        bank.classList.remove('cutie-gap-match-choices--drag-over');

        const data = e.dataTransfer?.getData('text/plain');
        if (data?.startsWith('gap:')) {
          // Dropping from a gap back to the word bank
          const gapId = data.slice(4);
          this.removeChoiceFromGap(gapId);
        }
        // A drag replaces any click selection, which may be the dropped choice
        this.clearSelection();
      }));

      // Click on word bank area (not on a choice) to return a selected choice
      bank.addEventListener('click', this.reportingEdits((e: MouseEvent) => {
        if (!this.enabled) return;
        // Only handle clicks on bank background (including group sections), not on choices
        const target = e.target as HTMLElement;
        if (!target.closest('.cutie-gap-text') && this.selectedChoice && this.selectedFromGap) {
          this.removeChoiceFromGap(this.selectedFromGap);
          this.clearSelection();
        }
      }));
    }
  }

  /**
   * Register a choice element with the controller
   */
  registerChoice(
    choice: MatchGroupMember,
    element: HTMLElement,
    maxCount: number,
    content: string
  ): void {
    const choiceId = choice.identifier;
    this.choiceElements.set(choiceId, element);
    this.choiceMaxCounts.set(choiceId, maxCount);
    this.choiceUseCounts.set(choiceId, 0);
    this.choiceContents.set(choiceId, content);

    this.choiceMembers.set(choiceId, choice);

    this.wireChoiceEvents(choiceId, element);
  }

  /**
   * Register a gap element with the controller
   */
  registerGap(gap: MatchGroupMember, element: HTMLElement): void {
    const gapId = gap.identifier;
    this.gapElements.set(gapId, element);

    // A gap is named by the sentence around it (see contextLabels); what it
    // holds, the learner's answer, describes it
    const content = element.querySelector<HTMLElement>('.cutie-gap-content');
    if (content) {
      content.id = this.context.ids.id('gap-value', this.responseIdentifier, gapId);
      addAriaDescribedBy(element, content.id);
    }

    this.gapMembers.set(gapId, gap);

    this.wireGapEvents(gapId, element);
    this.syncGap(gapId);
  }

  /**
   * Whether a gap is a working control right now: while a choice is held, the
   * gaps that can take it and the gap it came from (activating that one
   * cancels); otherwise the filled gaps (pick up, remove). None while the
   * interaction is disabled.
   */
  private isGapActionable(gapId: string): boolean {
    if (!this.enabled) return false;
    if (this.selectedChoice) {
      return gapId === this.selectedFromGap
        || this.canPlaceInGap(gapId, this.selectedChoice, this.selectedFromGap);
    }
    return this.gapAssignments.has(gapId);
  }

  /**
   * Bring a gap's tab stop and disabled state up to date, as match does its
   * slots: an actionable gap is a tab stop; any other is not focusable at all,
   * so a click can't strand focus on it, and is aria-disabled. While read only
   * every gap stays a tab stop, aria-disabled, so placements and correct
   * answers can be reviewed; while disabled (a submission pending) none is
   * focusable. A filled gap is described with how to move its choice only
   * while enabled.
   *
   * Removing a focused gap's tabindex drops focus to the page. Keyboard paths
   * move focus first (see the gap's Backspace and Escape); a drag or a state
   * change while a gap has focus doesn't, as with match's slots.
   */
  private syncGap(gapId: string): void {
    const element = this.gapElements.get(gapId);
    if (!element) return;
    const actionable = this.isGapActionable(gapId);
    if (actionable || (this.readOnly && !this.enabled)) {
      element.setAttribute('tabindex', '0');
    } else {
      element.removeAttribute('tabindex');
    }
    element.setAttribute('aria-disabled', String(!actionable));

    if (this.enabled && this.gapAssignments.has(gapId)) addAriaDescribedBy(element, this.instruction.id);
    else removeAriaDescribedBy(element, this.instruction.id);
  }

  private syncGaps(): void {
    for (const gapId of this.gapElements.keys()) this.syncGap(gapId);
  }

  /**
   * Focus a choice in its word bank, making it the bank's tab stop
   */
  private focusChoice(choiceId: string): void {
    const element = this.choiceElements.get(choiceId);
    if (!element) return;
    updateRovingTabindex(this.bankChoices(choiceId), element);
    element.focus();
  }

  /**
   * Wire up event listeners for a choice element
   */
  private wireChoiceEvents(choiceId: string, element: HTMLElement): void {
    // Click to select/deselect
    element.addEventListener('click', () => {
      if (!this.enabled) return;
      if (this.isChoiceExhausted(choiceId)) return;

      if (this.selectedChoice === choiceId && !this.selectedFromGap) {
        this.clearSelection();
      } else {
        this.selectChoice(choiceId, null);
      }
    });

    // Keyboard: Enter/Space to select, Escape to cancel
    element.addEventListener('keydown', (e) => {
      if (!this.enabled) return;

      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (this.isChoiceExhausted(choiceId)) return;

        if (this.selectedChoice === choiceId && !this.selectedFromGap) {
          this.clearSelection();
        } else {
          this.selectChoice(choiceId, null);
        }
      } else if (e.key === 'Escape') {
        this.clearSelection();
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        focusNext(this.bankChoices(choiceId), choiceId);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        focusPrev(this.bankChoices(choiceId), choiceId);
      }
    });

    // Drag and drop
    element.addEventListener('dragstart', (e) => {
      // Not enabled (a pending submission, or read only), nothing is dragged
      if (!this.enabled) {
        e.preventDefault();
        return;
      }
      if (this.isChoiceExhausted(choiceId)) {
        e.preventDefault();
        return;
      }

      // A drag replaces any click selection, and its drop-target highlights
      this.clearSelection();
      e.dataTransfer?.setData('text/plain', `choice:${choiceId}`);
      this.drag = { choiceId, fromGapId: null };
      element.classList.add('cutie-gap-text--dragging');

      // Highlight valid drop targets
      highlightDropTargets(
        this.gapElements.values(),
        'cutie-gap--drop-target',
        (el) => {
          const gapId = el.getAttribute('data-identifier');
          return gapId ? this.canPlaceInGap(gapId, choiceId, null) : false;
        }
      );
    });

    element.addEventListener('dragend', () => {
      this.drag = null;
      element.classList.remove('cutie-gap-text--dragging');
      clearDropTargetHighlights(this.gapElements.values(), 'cutie-gap--drop-target');
    });
  }

  /**
   * Wire up event listeners for a gap element
   */
  private wireGapEvents(gapId: string, element: HTMLElement): void {
    // Click behavior depends on state
    element.addEventListener('click', this.reportingEdits(() => {
      if (!this.enabled) return;

      const currentChoiceInGap = this.gapAssignments.get(gapId);

      if (this.selectedChoice) {
        this.placeSelection(gapId);
      } else if (currentChoiceInGap) {
        // Gap has a choice and nothing is selected - pick it up
        this.selectChoice(currentChoiceInGap, gapId);
      }
    }));

    // Keyboard: Enter/Space to place or pick up, Delete/Backspace to remove
    element.addEventListener('keydown', this.reportingEdits((e: KeyboardEvent) => {
      if (!this.enabled) return;

      const currentChoiceInGap = this.gapAssignments.get(gapId);

      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();

        if (this.selectedChoice) {
          this.placeSelection(gapId);
        } else if (currentChoiceInGap) {
          this.selectChoice(currentChoiceInGap, gapId);
        }
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        if (currentChoiceInGap) {
          this.removeChoiceFromGap(gapId);
          // Drop any selection too: it may be this very choice, picked up
          this.clearSelection();
          // The emptied gap is inert now; follow the choice back to its bank
          this.focusChoice(currentChoiceInGap);
        }
      } else if (e.key === 'Escape') {
        const held = this.selectedChoice;
        const fromGap = this.selectedFromGap;
        this.clearSelection();
        // An empty gap is inert again; return focus to where the selection began
        if (held && !element.hasAttribute('tabindex')) {
          if (fromGap) {
            this.gapElements.get(fromGap)?.focus();
          } else {
            this.focusChoice(held);
          }
        }
      }
    }));

    // Drag and drop - gaps can be dragged FROM when filled
    element.addEventListener('dragstart', (e) => {
      if (!this.enabled) {
        e.preventDefault();
        return;
      }

      const currentChoiceInGap = this.gapAssignments.get(gapId);
      if (!currentChoiceInGap) {
        e.preventDefault();
        return;
      }

      // A drag replaces any click selection, and its drop-target highlights
      this.clearSelection();
      e.dataTransfer?.setData('text/plain', `gap:${gapId}`);
      this.drag = { choiceId: currentChoiceInGap, fromGapId: gapId };
      element.classList.add('cutie-gap--dragging');

      // Highlight valid drop targets (other gaps and the word bank)
      highlightDropTargets(
        this.gapElements.values(),
        'cutie-gap--drop-target',
        (el) => {
          const gapIdFromEl = el.getAttribute('data-identifier');
          return gapIdFromEl ? this.canPlaceInGap(gapIdFromEl, currentChoiceInGap, gapId) : false;
        }
      );
      this.bankFor(currentChoiceInGap)?.classList.add('cutie-gap-match-choices--drop-target');
    });

    element.addEventListener('dragend', () => {
      this.drag = null;
      element.classList.remove('cutie-gap--dragging');
      clearDropTargetHighlights(this.gapElements.values(), 'cutie-gap--drop-target');
      for (const bank of this.choiceBanks) {
        bank.classList.remove('cutie-gap-match-choices--drop-target');
        bank.classList.remove('cutie-gap-match-choices--drag-over');
      }
    });

    // Drag over - accept drops. Only signal droppable (preventDefault) and
    // light up this gap when the dragged choice is actually allowed here — the
    // same match-group restriction the persistent drop-target highlight uses.
    // getData is unavailable during dragover, so we rely on the choice tracked
    // at dragstart; when unknown (e.g. an external drag) fall back to allowing.
    element.addEventListener('dragover', (e) => {
      if (!this.enabled) return;

      const data = e.dataTransfer?.types.includes('text/plain');
      if (!data) return;

      if (this.drag && !this.canPlaceInGap(gapId, this.drag.choiceId, this.drag.fromGapId)) {
        return;
      }

      e.preventDefault();
      element.classList.add('cutie-gap--drag-over');
    });

    element.addEventListener('dragleave', () => {
      element.classList.remove('cutie-gap--drag-over');
    });

    element.addEventListener('drop', this.reportingEdits((e: DragEvent) => {
      if (!this.enabled) return;
      e.preventDefault();
      element.classList.remove('cutie-gap--drag-over');

      const data = e.dataTransfer?.getData('text/plain');
      if (!data) return;

      if (data.startsWith('choice:')) {
        // Dropping a choice from the word bank
        this.moveChoiceToGap(gapId, data.slice(7), null);
      } else if (data.startsWith('gap:')) {
        // Dropping from another gap
        const sourceGapId = data.slice(4);
        if (sourceGapId === gapId) return; // Same gap, ignore
        const choiceId = this.gapAssignments.get(sourceGapId);
        if (choiceId) this.moveChoiceToGap(gapId, choiceId, sourceGapId);
      }
      // A drag replaces any click selection, which may be the dragged choice
      this.clearSelection();
    }));
  }

  /**
   * Whether a choice may go in a gap: match-group allows it, and the response
   * stays within max-associations. Pairs the edit removes don't count: the
   * gap's current pair, which the choice replaces, and, when the choice is
   * moved out of fromGapId, that gap's pair (as match's canPlaceInSlot frees
   * them).
   */
  private canPlaceInGap(gapId: string, choiceId: string, fromGapId: string | null): boolean {
    if (!this.matchGroupsAllow(gapId, choiceId)) return false;
    if (this.maxAssociations === 0) return true;

    let freed = this.gapAssignments.has(gapId) ? 1 : 0;
    if (this.isMoveFrom(fromGapId, choiceId, gapId)) freed++;
    return this.gapAssignments.size - freed < this.maxAssociations;
  }

  /**
   * Whether putting a choice in a gap moves it out of fromGapId: the choice
   * really is in that gap, and it's another gap than the target
   */
  private isMoveFrom(fromGapId: string | null, choiceId: string, gapId: string): fromGapId is string {
    return fromGapId !== null && fromGapId !== gapId && this.gapAssignments.get(fromGapId) === choiceId;
  }

  /**
   * Put a choice in a gap, taking it out of fromGapId first when it's moved
   * from one, so a move never counts as an extra pair. Announces and returns
   * false when the choice can't go there.
   */
  private moveChoiceToGap(gapId: string, choiceId: string, fromGapId: string | null): boolean {
    if (!this.canPlaceInGap(gapId, choiceId, fromGapId)) {
      this.announceInvalidPlacement(choiceId);
      return false;
    }
    if (this.isMoveFrom(fromGapId, choiceId, gapId)) {
      this.removeChoiceFromGap(fromGapId, true);
    }
    this.placeChoiceInGap(gapId, choiceId);
    return true;
  }

  /**
   * Activate a gap while a choice is held: the gap it came from cancels; any
   * other takes the choice, or announces why it can't (keeping the selection).
   */
  private placeSelection(gapId: string): void {
    const choiceId = this.selectedChoice;
    if (!choiceId) return;
    if (this.selectedFromGap === gapId) {
      this.clearSelection();
      return;
    }
    if (this.moveChoiceToGap(gapId, choiceId, this.selectedFromGap)) this.clearSelection();
  }

  /**
   * Whether match-group lets a choice go in a gap: the choice's match-group,
   * if any, names the gap, and the gap's, if any, names the choice
   */
  private matchGroupsAllow(gapId: string, choiceId: string): boolean {
    const choice = this.choiceMembers.get(choiceId);
    const gap = this.gapMembers.get(gapId);
    return !choice || !gap || matchGroupsAllow(choice, gap);
  }

  /**
   * Announce that a placement attempt was rejected (e.g. match-group
   * incompatibility between the choice and the gap).
   */
  private announceInvalidPlacement(choiceId: string): void {
    const content = this.choiceContents.get(choiceId) ?? '';
    announce(this.context, `${content} cannot be placed in this gap.`);
  }

  /**
   * Size each gap to the widest choice match-group lets it accept, so placing a
   * choice (or showing the correct answer above a gap) never reflows the
   * content. Measures rendered text, so the gaps must be in the document; the
   * width is set in em so it follows the gap's font size.
   */
  sizeGapsToChoices(): void {
    for (const [gapId, gap] of this.gapElements) {
      const style = getComputedStyle(gap);
      const fontSize = parseFloat(style.fontSize);
      if (!(fontSize > 0)) continue;

      // min-width covers the padding and border too when the host styles
      // gaps as border-box, so add them to the measured text width
      const boxExtra = style.boxSizing === 'border-box'
        ? [style.paddingLeft, style.paddingRight, style.borderLeftWidth, style.borderRightWidth]
          .reduce((sum, value) => sum + (parseFloat(value) || 0), 0)
        : 0;

      // Measure as filled-gap content, inside the gap so its styles apply
      const probe = document.createElement('span');
      probe.className = 'cutie-gap-content';
      probe.setAttribute('aria-hidden', 'true');
      // Shown whatever the gap's state (an empty gap hides its content)
      probe.style.cssText = 'display: inline; position: absolute; visibility: hidden; white-space: nowrap;';
      gap.appendChild(probe);

      let width = 0;
      for (const [choiceId, content] of this.choiceContents) {
        if (!this.matchGroupsAllow(gapId, choiceId)) continue;
        probe.textContent = content;
        width = Math.max(width, probe.getBoundingClientRect().width);
      }
      probe.remove();

      if (width > 0) {
        gap.style.setProperty('--cutie-gap-fill-width', `${(width + boxExtra) / fontSize}em`);
      }
    }
  }

  /**
   * Select a choice for placement
   * @param choiceId The choice identifier
   * @param fromGapId If selecting from a filled gap, the gap identifier
   */
  selectChoice(choiceId: string, fromGapId: string | null): void {
    this.clearSelection();
    this.selectedChoice = choiceId;
    this.selectedFromGap = fromGapId;

    // Highlight the source element
    if (fromGapId) {
      const gapElement = this.gapElements.get(fromGapId);
      if (gapElement) {
        gapElement.classList.add('cutie-gap--selected');
      }
    } else {
      const element = this.choiceElements.get(choiceId);
      if (element) {
        element.classList.add('cutie-gap-text--selected');
        element.setAttribute('aria-selected', 'true');
      }
    }

    // Highlight valid drop targets
    highlightDropTargets(
        this.gapElements.values(),
        'cutie-gap--drop-target',
        (el) => {
          const gapId = el.getAttribute('data-identifier');
          return gapId ? this.canPlaceInGap(gapId, choiceId, fromGapId) : false;
        }
      );

    // Show the choice's home bank as a drop target when moving from a gap
    if (fromGapId) {
      this.bankFor(choiceId)?.classList.add('cutie-gap-match-choices--drop-target');
    }

    // Make only the gaps that can accept this choice (and the gap it came
    // from) tab stops, so keyboard and screen-reader users Tab through the
    // valid targets only — the same match-group restriction the visual
    // drop-target highlight uses. Invalid gaps stay out of the tab order
    // rather than silently rejecting Enter.
    this.syncGaps();
    let availableGaps = 0;
    for (const gapId of this.gapElements.keys()) {
      if (this.canPlaceInGap(gapId, choiceId, fromGapId)) availableGaps++;
    }

    const content = this.choiceContents.get(choiceId) ?? '';
    const gapWord = availableGaps === 1 ? 'gap' : 'gaps';
    if (fromGapId) {
      announce(this.context,`${content} picked up from gap. ${availableGaps} ${gapWord} available. Move it to another gap, or return it to the word bank.`);
    } else {
      announce(this.context,`${content} selected. ${availableGaps} ${gapWord} available. Tab to a gap and press Enter to place it.`);
    }
  }

  /**
   * Clear the current selection
   */
  clearSelection(): void {
    if (this.selectedChoice) {
      // Clear highlighting from source
      if (this.selectedFromGap) {
        const gapElement = this.gapElements.get(this.selectedFromGap);
        if (gapElement) {
          gapElement.classList.remove('cutie-gap--selected');
        }
      } else {
        const element = this.choiceElements.get(this.selectedChoice);
        if (element) {
          element.classList.remove('cutie-gap-text--selected');
          element.setAttribute('aria-selected', 'false');
        }
      }

      this.selectedChoice = null;
      this.selectedFromGap = null;

      // Clear drop target highlights
      clearDropTargetHighlights(this.gapElements.values(), 'cutie-gap--drop-target');
      for (const bank of this.choiceBanks) {
        bank.classList.remove('cutie-gap-match-choices--drop-target');
      }

      // With nothing selected, only the filled gaps are tab stops
      this.syncGaps();
    }
  }

  /**
   * Record a choice in a gap, returning the gap's previous choice to the
   * bank. The rules aren't checked here: callers check with canPlaceInGap
   * first, freeing any pairs the edit removes (as MatchAssociations' add and
   * canAdd).
   *
   * @param silent - Don't announce the placement (restoring a response)
   */
  placeChoiceInGap(gapId: string, choiceId: string, silent = false): void {
    // If gap already has a choice, remove it first
    if (this.gapAssignments.has(gapId)) {
      this.removeChoiceFromGap(gapId, true);
    }

    // Update assignments and counts
    this.gapAssignments.set(gapId, choiceId);
    const currentCount = this.choiceUseCounts.get(choiceId) ?? 0;
    this.choiceUseCounts.set(choiceId, currentCount + 1);

    // Update gap visual state
    const gapElement = this.gapElements.get(gapId);
    if (gapElement) {
      gapElement.classList.add('cutie-gap--filled');
      gapElement.setAttribute('data-choice-identifier', choiceId);
      gapElement.setAttribute('draggable', 'true');

      const content = this.choiceContents.get(choiceId) ?? '';

      // Update gap content: the choice, and a period read but not drawn, so
      // as a description it doesn't run into the next
      gapElement.querySelector('.cutie-gap-content')?.replaceChildren(content, createPunctuation('.'));
    }

    // Update choice exhaustion state, and which gaps are tab stops
    this.updateChoiceExhaustion(choiceId);
    this.syncGaps();

    if (!silent) {
      const content = this.choiceContents.get(choiceId) ?? '';
      announce(this.context,`${content} placed in gap.`);
    }
  }

  /**
   * Remove a choice from a gap
   */
  removeChoiceFromGap(gapId: string, silent = false): void {
    const choiceId = this.gapAssignments.get(gapId);
    if (!choiceId) return;

    // Update assignments and counts
    this.gapAssignments.delete(gapId);
    const currentCount = this.choiceUseCounts.get(choiceId) ?? 0;
    this.choiceUseCounts.set(choiceId, Math.max(0, currentCount - 1));

    // Update gap visual state
    const gapElement = this.gapElements.get(gapId);
    if (gapElement) {
      gapElement.classList.remove('cutie-gap--filled');
      gapElement.removeAttribute('data-choice-identifier');
      gapElement.setAttribute('draggable', 'false');


      // Update gap content
      gapElement.querySelector('.cutie-gap-content')?.replaceChildren();
    }

    // Update choice exhaustion state, and which gaps are tab stops
    this.updateChoiceExhaustion(choiceId);
    this.syncGaps();

    if (!silent) {
      const content = this.choiceContents.get(choiceId) ?? '';
      announce(this.context,`${content} returned to word bank.`);
    }
  }

  /**
   * Check if a choice has reached its matchMax limit
   */
  isChoiceExhausted(choiceId: string): boolean {
    const maxCount = this.choiceMaxCounts.get(choiceId) ?? 0;
    // matchMax=0 means unlimited
    if (maxCount === 0) return false;

    const currentCount = this.choiceUseCounts.get(choiceId) ?? 0;
    return currentCount >= maxCount;
  }

  /**
   * Update the visual exhaustion state of a choice
   */
  private updateChoiceExhaustion(choiceId: string): void {
    const element = this.choiceElements.get(choiceId);
    if (!element) return;

    if (this.isChoiceExhausted(choiceId)) {
      element.classList.add('cutie-gap-text--exhausted');
      element.setAttribute('aria-disabled', 'true');
      element.setAttribute('draggable', 'false');
    } else {
      element.classList.remove('cutie-gap-text--exhausted');
      element.setAttribute('aria-disabled', 'false');
      element.setAttribute('draggable', 'true');
    }
  }

  /**
   * Enable or disable the interaction
   */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;

    // Update container state
    if (enabled) {
      this.container.classList.remove('cutie-gap-match-interaction--disabled');
    } else {
      this.container.classList.add('cutie-gap-match-interaction--disabled');
    }

    // Update choice elements
    for (const [choiceId, element] of this.choiceElements) {
      if (enabled) {
        element.removeAttribute('disabled');
        this.updateChoiceExhaustion(choiceId);
      } else {
        element.setAttribute('disabled', '');
        element.setAttribute('tabindex', '-1');
        element.setAttribute('aria-disabled', 'true');
        element.setAttribute('draggable', 'false');
      }
    }

    if (enabled) {
      this.initRovingTabindex();
    }

    // Update gap elements: draggable only while enabled and filled
    for (const [gapId, element] of this.gapElements) {
      element.setAttribute('draggable', enabled && this.gapAssignments.has(gapId) ? 'true' : 'false');
    }

    // Clear any selection when disabled
    if (!enabled) {
      this.clearSelection();
    }

    this.syncGaps();
  }

  /**
   * Make the interaction read-only while the response is final (call after
   * setEnabled(false)): the gaps become tab stops again, aria-disabled and
   * without the instruction to move them, so the learner can review the
   * placements from the keyboard, and the word bank's tokens are
   * aria-disabled whatever they held.
   */
  setReadOnly(readOnly: boolean): void {
    this.readOnly = readOnly;
    this.container.classList.toggle('cutie-gap-match-interaction--readonly', readOnly);
    this.syncGaps();

    if (!readOnly) {
      // Only while enabled: leaving read only for a pending submission
      // (disabled) keeps every token non-draggable and aria-disabled
      if (this.enabled) {
        for (const [choiceId] of this.choiceElements) this.updateChoiceExhaustion(choiceId);
      }
      return;
    }

    for (const element of this.choiceElements.values()) {
      element.setAttribute('aria-disabled', 'true');
    }
  }

  /**
   * Wrap a learner-event listener so any response change it causes is
   * reported once to the item state (see reportResponseChanges).
   */
  private reportingEdits<E extends Event>(listener: (event: E) => void): (event: E) => void {
    return reportResponseChanges(this.context, () => this.getResponse(), listener);
  }

  /**
   * Get the current response as an array of directed pairs
   */
  getResponse(): string[] {
    const pairs: string[] = [];
    for (const [gapId, choiceId] of this.gapAssignments) {
      pairs.push(`${choiceId} ${gapId}`);
    }
    return pairs;
  }

  /**
   * Initialize from default values, keeping the pairs the rules allow
   * (max-associations, match-group)
   */
  initializeFromDefaults(defaults: string[]): void {
    for (const pair of defaults) {
      const [choiceId, gapId] = pair.split(' ');
      if (choiceId && gapId && this.gapElements.has(gapId) && this.choiceElements.has(choiceId)
          && this.canPlaceInGap(gapId, choiceId, null)) {
        this.placeChoiceInGap(gapId, choiceId, true);
      }
    }
  }
}
