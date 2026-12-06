"use client";

import { useEffect } from "react";

/** Fragments are not sent to the server; retain the former Main-book bookmark. */
export function LegacyObservatoryAlias() {
  useEffect(() => {
    if (window.location.hash === "#observatory") {
      window.location.replace("/main#observatory");
    }
  }, []);
  return null;
}
