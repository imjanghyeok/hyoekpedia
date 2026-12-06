// Display rotation only: eligibility and article section remain owned by the public document API.
export function dailyWordSlot(total: number, size: number, now = new Date()) {
  if (
    !Number.isSafeInteger(total) ||
    total <= 0 ||
    !Number.isSafeInteger(size) ||
    size <= 0 ||
    !Number.isFinite(now.valueOf())
  )
    return null;
  const day = Math.floor((now.valueOf() + 9 * 60 * 60 * 1000) / 86400000);
  const index = ((day % total) + total) % total;
  return {
    page: Math.floor(index / size),
    offset: index % size,
    date: new Date(day * 86400000).toISOString().slice(0, 10),
  };
}
