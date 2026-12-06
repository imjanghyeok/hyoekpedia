"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { AnchorHTMLAttributes } from "react";

/** A Knowledge document owns its CSP and third-party lifetime; crossing it needs a new document. */
export function PublicLink({
  href,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const pathname = usePathname();
  // Owner writing uses a full navigation so the editor's beforeunload guard can protect drafts.
  if (
    href.startsWith("/knowledge/") ||
    (pathname ?? "").startsWith("/knowledge/") ||
    (pathname ?? "").startsWith("/workspace/write") ||
    (pathname ?? "").startsWith("/workspace/documents/")
  )
    return <a href={href} {...props} />;
  return <Link href={href} {...props} />;
}
