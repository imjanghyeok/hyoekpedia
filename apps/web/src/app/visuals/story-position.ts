export function storyPosition(
  rects: { top: number; bottom: number; height: number }[],
  center: number,
  reachable = { minimum: -Infinity, maximum: Infinity }
) {
  let index = 0,
    distance = Infinity,
    progress = 0;
  rects.forEach((r, i) => {
    const d = center < r.top ? r.top - center : center > r.bottom ? center - r.bottom : 0;
    if (d < distance) {
      index = i;
      distance = d;
      const start = Math.max(r.top, reachable.minimum);
      const end = Math.min(r.bottom, reachable.maximum);
      progress = Math.max(0, Math.min(1, (center - start) / Math.max(1, end - start)));
    }
  });
  return { index, progress };
}
