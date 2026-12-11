/* spell-checker: ignore xspattern Xspattern */
// xspattern ships types, but its package.json exports map has no "types"
// condition, so nodenext resolution can't find them. This points at its own
// declarations rather than copying them.
declare module 'xspattern' {
  type Xspattern = typeof import('../../../../node_modules/xspattern/dist/xspattern.js');
  export const compile: Xspattern['compile'];
}
