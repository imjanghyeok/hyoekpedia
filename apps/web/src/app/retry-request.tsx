"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

export function RetryRequest() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => startTransition(() => router.refresh())}
    >
      {pending ? "다시 불러오는 중…" : "다시 시도"}
    </button>
  );
}
