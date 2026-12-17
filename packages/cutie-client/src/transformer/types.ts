import type { IdScope } from './idScope.js';

/**
 * Result returned by a response accessor, including the value and validation state
 */
export interface ResponseAccessorResult {
  value: TypedValue;
  valid: boolean;
}

/**
 * Result of collecting all responses, including validation summary
 */
export interface CollectResult {
  responses: ResponseData;
  valid: boolean;
  invalidCount: number;
}

/**
 * Options for reading a response through its accessor
 */
export interface ResponseAccessorOptions {
  /**
   * When true, report the value and validity without side effects: no
   * validation message is rendered and nothing is announced. Defaults to false
   * (submit-time behavior: validation errors are shown and announced).
   */
  silent?: boolean;
}

/**
 * Function that retrieves current response value from an interaction
 */
export type ResponseAccessor = (options?: ResponseAccessorOptions) => ResponseAccessorResult;

/**
 * Listener invoked with the current value of every response, valid or not
 */
export type ResponseChangeListener = (responses: ResponseData) => void;

/**
 * How a value of each QTI base type an interaction collects is written in a
 * TypedValue
 */
export interface BaseTypeValues {
  /** The text the learner entered, in XSD lexical form (see typedResponse) */
  integer: string;
  float: string;
  string: string;
  identifier: string;
  pair: [string, string];
  directedPair: [string, string];
}

/**
 * A response's value with its type, the form cutie-core takes: `base` for
 * single cardinality, `list` for multiple and ordered, each holding the value
 * under its base type, such as `{ base: { float: "2.5" } }` or
 * `{ list: { identifier: ['A', 'B'] } }`. null is NULL, the only value
 * interactions give a record response.
 *
 * The format is that of QTI 3 Implementation Guide Appendix C, "JSON Binding
 * for QTI variables in PCI".
 */
export type TypedValue =
  | { base: { [Type in keyof BaseTypeValues]: { [Key in Type]: BaseTypeValues[Type] } }[keyof BaseTypeValues] | null }
  | { list: { [Type in keyof BaseTypeValues]: { [Key in Type]: BaseTypeValues[Type][] } }[keyof BaseTypeValues] | null }
  | { record: null };

/**
 * The learner's responses, by response identifier, as cutie-core's
 * submitResponse takes them
 */
export type ResponseData = Record<string, TypedValue>;

/**
 * What the learner can do with the interactions:
 * - `'enabled'`: respond
 * - `'disabled'`: nothing for now, as while a submission is pending; the controls show disabled
 * - `'readonly'`: nothing, as the response is final (submitted, under review, or a preview);
 *   interactions may show the response as content in place of their controls
 *
 * A template carrying a qti-correct-response (a finished attempt that shows
 * the correct answers) must be shown `'readonly'`: its marks describe
 * focusable review displays that only that state draws.
 */
export type InteractionState = 'enabled' | 'disabled' | 'readonly';

/**
 * Observer callback for state changes
 */
export type StateObserver = (state: { interactionState: InteractionState }) => void;

/**
 * Manages style injection for handlers.
 * Ensures styles are only injected once per ID.
 */
export interface StyleManager {
  /**
   * Register a style block with a unique ID.
   * If the ID already exists, the style will not be re-injected.
   *
   * @param id - Unique identifier for this style block
   * @param css - CSS content to inject
   */
  addStyle(id: string, css: string): void;

  /**
   * Check if a style ID has already been registered
   */
  hasStyle(id: string): boolean;
}

/**
 * Central state manager for an item instance.
 * Manages response collection and interaction enabled state with observer pattern.
 */
export interface ItemState {
  // Response collection
  registerResponse(responseIdentifier: string, accessor: ResponseAccessor): void;
  getResponse(responseIdentifier: string): TypedValue | undefined;
  collectAll(): CollectResult;
  getResponseIdentifiers(): string[];
  unregisterResponse(responseIdentifier: string): void;

  /**
   * Signal that a learner edit changed a response value. Handlers call this
   * from learner-edit event paths only — never when restoring values
   * programmatically (e.g. from qti-default-value).
   */
  notifyResponseChange(): void;

  // State management with observer pattern
  readonly interactionState: InteractionState;
  setInteractionState(interactionState: InteractionState): void;
  addObserver(observer: StateObserver): void;
  removeObserver(observer: StateObserver): void;
}

/**
 * Context passed through transformation pipeline
 */
export interface TransformContext {
  /**
   * The mount's id scope. Every id and name a handler generates comes from
   * it, never built by hand, so they stay unique when several items share
   * the page.
   */
  ids: IdScope;

  /**
   * Function to recursively transform child elements
   * Injected to avoid circular dependencies
   */
  transformChildren?: (element: Element) => DocumentFragment;

  /**
   * Transform a single element (preserving the element itself, not just its
   * children). Use when a handler needs an authored wrapper — e.g. a
   * qti-layout-row grid — to survive into the output. Injected to avoid
   * circular dependencies.
   */
  transformNode?: (element: Element) => DocumentFragment;

  /**
   * Item state manager for response collection and interaction state.
   * Handlers use this to register response accessors and observe state changes.
   */
  itemState?: ItemState;

  /**
   * Style manager for injecting CSS.
   * Handlers use this to register styles that can use pseudo-selectors and pseudo-elements.
   */
  styleManager?: StyleManager;

  /**
   * Register a callback to run after transformed content is mounted into the DOM.
   * Use for operations requiring elements to be connected (e.g., dialog.showModal()).
   */
  onMount?: (callback: () => void) => void;

  /**
   * Register a teardown callback to run when this render is torn down: on the
   * next update() or on unmount. Use for resources a render sets up outside its
   * own DOM (e.g., document-level event listeners).
   */
  onCleanup?: (callback: () => void) => void;

  /**
   * Register a teardown callback to run only when the item is unmounted. Use for
   * resources that must persist across renders.
   */
  onUnmount?: (callback: () => void) => void;

  /**
   * The top-level container element that the item is rendered into.
   * Useful for focus management (e.g., restoring focus after a modal closes).
   */
  containerElement?: HTMLElement;

  /**
   * Persistent state bag that survives across update() calls.
   * Handlers can read/write arbitrary keyed data. Cleared on unmount().
   */
  state?: Map<string, unknown>;
}

/**
 * Handler interface for transforming elements
 */
export interface ElementHandler {
  /**
   * Check if this handler can process the given element
   */
  canHandle(element: Element): boolean;

  /**
   * Transform the element into a DocumentFragment
   */
  transform(element: Element, context: TransformContext): DocumentFragment;
}

/**
 * Registration entry for a handler
 */
export interface HandlerRegistration {
  /** Descriptive name for debugging */
  name: string;
  /** The handler instance */
  handler: ElementHandler;
  /** Priority (lower number = higher priority) */
  priority: number;
}
