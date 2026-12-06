import "server-only";
import { cache } from "react";
import { serverApiOrigin } from "@/lib/server-api";
import type { PublicResult } from "@/lib/public-server";
import type { PublicProject, ProjectPage } from "./types";
async function read<T>(path: string): Promise<PublicResult<T>> {
  try {
    const response = await fetch(`${serverApiOrigin()}${path}`, {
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
export const publicProject = cache((slug: string) =>
  read<PublicProject>(`/api/public/projects/${encodeURIComponent(slug)}`)
);
export const publicProjects = (page = 0) =>
  read<ProjectPage>(`/api/public/projects?page=${page}&size=20`);

export const publicAppliedIn = (slug: string) =>
  read<ProjectPage["items"]>(`/api/public/documents/${encodeURIComponent(slug)}/projects`);
