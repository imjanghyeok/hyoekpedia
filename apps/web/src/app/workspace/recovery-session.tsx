"use client";

import { useEffect } from "react";
import { clearRecovery, RECOVERY_CHANNEL, RECOVERY_LOGOUT } from "./documents/draft-recovery";

/** Clear tab-scoped copies when another open application tab signs out. */
export function RecoverySession() {
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel(RECOVERY_CHANNEL);
    channel.onmessage = (event) => {
      if (event.data !== "logout") return;
      try {
        clearRecovery(window.sessionStorage);
      } catch {
        /* Restricted storage has no usable recovery. */
      }
      window.dispatchEvent(new Event(RECOVERY_LOGOUT));
    };
    return () => channel.close();
  }, []);
  return null;
}
