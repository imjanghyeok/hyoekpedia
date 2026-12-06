import "server-only";
import { cache } from "react";
import { serverApiOrigin } from "@/lib/server-api";
import type { PublicResult } from "@/lib/public-server";
import type { PublicReadingPath, ReadingPage } from "./types";
async function read<T>(path: string): Promise<PublicResult<T>> {
  try {
    const response = await fetch(`${serverApiOrigin()}/api/public/${path}`, {
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    if (response.status === 404) return { kind: "not-found" };
    if (!response.ok) return { kind: "unavailable" };
    return { kind: "ok", data: (await response.json()) as T };
  } catch {
    return { kind: "unavailable" };
  }
}
export const readingPaths = cache((page = 0) =>
  read<ReadingPage<PublicReadingPath>>(`reading-paths?page=${page}&size=20`)
);
export const readingPath = cache((slug: string) =>
  read<PublicReadingPath>(`reading-paths/${encodeURIComponent(slug)}`)
);
export const documentPaths = cache((slug: string) =>
  read<PublicReadingPath[]>(`documents/${encodeURIComponent(slug)}/reading-paths`)
);
