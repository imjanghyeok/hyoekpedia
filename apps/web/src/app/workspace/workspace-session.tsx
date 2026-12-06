"use client";

import { clearRecoveryOnLogout } from "./documents/draft-recovery";

import { useEffect, useState } from "react";

import {
  stateForResponseStatus,
  type OwnerSession,
  type WorkspaceSessionState,
} from "./session-state";
import { WorkspaceSessionView } from "./workspace-session-view";

export function WorkspaceSession({ initialOwner }: { initialOwner?: OwnerSession }) {
  const [state, setState] = useState<WorkspaceSessionState>(
    initialOwner ? { kind: "authenticated", owner: initialOwner } : { kind: "loading" }
  );

  useEffect(() => {
    if (initialOwner) {
      return;
    }
    const controller = new AbortController();

    void fetch("/api/workspace/owner", {
      cache: "no-store",
      credentials: "same-origin",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          setState(stateForResponseStatus(response.status));
          return;
        }
        const owner = (await response.json()) as OwnerSession;
        setState({ kind: "authenticated", owner });
      })
      .catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          setState({ kind: "error" });
        }
      });

    return () => controller.abort();
  }, [initialOwner]);

  async function logout() {
    clearRecoveryOnLogout();
    if (state.kind !== "authenticated") {
      return;
    }

    try {
      const response = await fetch("/api/workspace/session/logout", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          [state.owner.csrfHeaderName]: state.owner.csrfToken,
        },
      });
      setState(response.ok ? { kind: "loggedOut" } : stateForResponseStatus(response.status));
    } catch {
      setState({ kind: "error" });
    }
  }

  return <WorkspaceSessionView state={state} onLogout={() => void logout()} />;
}
