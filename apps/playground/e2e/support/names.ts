/**
 * Matches a component's name as a page may write it: its PascalCase form, or the folder's — the words joined by
 * nothing, one `-` or one `_`, in any case (`BoundNote`: `bound-note`, `bound_note`; `Bar3d`: `bar-3d`). A folder's
 * word starts a capital letter or a digit (`bar-3d` → `Bar3d`, `a1-2b` → `A12b`), so a joiner may sit before any of
 * them. Given the folder's form (`key-value-table`, a demo id or a URL segment) it matches the same set. A source
 * title is a file path; a kit's contract file may carry no name. Playwright-free: unit-tested.
 */
export const namedLike = (name: string): RegExp =>
  new RegExp(
    name
      .split(/[-_]|(?=[A-Z0-9])/)
      .filter((word) => word !== "")
      .join("[-_]?"),
    "i",
  );
