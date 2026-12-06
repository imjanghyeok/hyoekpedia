import type { PublicReadingPath } from "./types";

export function selectedReadingPath(
  paths: PublicReadingPath[],
  articleSlug: string,
  selectedPath?: string
) {
  if (!selectedPath || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(selectedPath)) return undefined;
  const path = paths.find((item) => item.slug === selectedPath);
  const position = path?.steps.findIndex((step) => step.slug === articleSlug) ?? -1;
  return path && position >= 0 ? { path, position } : undefined;
}
