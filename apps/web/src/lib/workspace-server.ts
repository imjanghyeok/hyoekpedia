import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import type { OwnerSession } from "@/app/workspace/session-state";
import { serverApiOrigin } from "@/lib/server-api";

export async function workspaceServerFetch(path: string): Promise<Response | undefined> {
  const cookieStore = await cookies();
  if (!cookieStore.has("KNOWLEDGE_OS_SESSION")) {
    redirect("/login?error=session-expired");
  }

  let response: Response;
  try {
    response = await fetch(`${serverApiOrigin()}${path}`, {
      cache: "no-store",
      headers: { Cookie: cookieStore.toString() },
    });
  } catch {
    return undefined;
  }

  if (response.status === 401) {
    redirect("/login?error=session-expired");
  }
  if (response.status === 403) {
    redirect("/login?error=denied");
  }
  return response;
}

export async function getWorkspaceOwner(): Promise<OwnerSession | undefined> {
  const response = await workspaceServerFetch("/api/workspace/owner");
  return response?.ok ? ((await response.json()) as OwnerSession) : undefined;
}
