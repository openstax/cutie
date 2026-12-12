/**
 * Ids and names for the elements a mounted item generates
 *
 * Generated ids and radio/checkbox names must be unique in the whole
 * document, which may hold several mounted items built from the same
 * identifiers. Every one is made here, from a prefix that belongs to the
 * mount, so each mount's ids stay apart.
 *
 * Parts are joined with `:`. QTI identifiers and authored ids (both NCName)
 * can't contain it, so different parts always give different ids, and a
 * generated id never equals a valid authored one.
 */
export interface IdScope {
  /**
   * The id for these parts, unique to this mount: the same parts give the
   * same id. Part order: first a literal kind naming the element's role
   * (`prompt`, `constraint`, `choice`), then the identifier parts, then any
   * literal suffixes. Elements share a kind only when their identifier parts
   * tell them apart: in practice the response identifier, which belongs to
   * one interaction.
   */
  id(...parts: string[]): string;

  /**
   * A new id for an element with no identifier of its own. Counts up for the
   * life of the scope.
   */
  next(kind: string): string;
}

const SEPARATOR = ':';

// Counts mounts in this copy of the module. Two separately bundled copies of
// the client on one page would both start at 1.
let mounts = 0;

/**
 * Create the id scope for one mount. Pass a prefix only for a fixed, known
 * output (as in specs); it must be unique in the document.
 */
export function createIdScope(prefix = `cutie-${++mounts}`): IdScope {
  let count = 0;
  const id = (...parts: string[]): string => [prefix, ...parts].join(SEPARATOR);
  return {
    id,
    next: (kind) => id(kind, String(++count)),
  };
}
