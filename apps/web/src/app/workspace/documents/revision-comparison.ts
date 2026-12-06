export type RevisionLine = { kind: "same" | "removed" | "added"; text: string };
/** Bounded LCS preserves repeated lines; large articles use full side-by-side text instead. */
export function compareRevisionLines(before: string, after: string): RevisionLine[] | undefined {
  const a = before.split("\n");
  const b = after.split("\n");
  if (a.length > 500 || b.length > 500) return undefined;
  const columns = b.length + 1;
  const lengths = new Uint16Array((a.length + 1) * columns);
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lengths[i * columns + j] =
        a[i] === b[j]
          ? 1 + lengths[(i + 1) * columns + j + 1]
          : Math.max(lengths[(i + 1) * columns + j], lengths[i * columns + j + 1]);
    }
  }
  const result: RevisionLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      result.push({ kind: "same", text: a[i++] });
      j++;
    } else if (
      i < a.length &&
      (j === b.length || lengths[(i + 1) * columns + j] >= lengths[i * columns + j + 1])
    ) {
      result.push({ kind: "removed", text: a[i++] });
    } else result.push({ kind: "added", text: b[j++] });
  }
  return result;
}
