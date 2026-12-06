export function readingPage(raw: string | string[] | undefined) {
  if (typeof raw !== "string" || !/^\d{1,10}$/.test(raw)) return 0;
  const page = Number(raw);
  return page <= 2147483647 ? page : 0;
}
