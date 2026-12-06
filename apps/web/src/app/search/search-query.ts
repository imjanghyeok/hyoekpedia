/** Match Java String.trim() and UTF-16 length in the public API contract. */
export function publicSearchQuery(value: string | string[] | undefined) {
  const query = Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
  let start = 0;
  let end = query.length;
  while (start < end && query.charCodeAt(start) <= 32) start += 1;
  while (end > start && query.charCodeAt(end - 1) <= 32) end -= 1;
  return query.slice(start, end);
}
