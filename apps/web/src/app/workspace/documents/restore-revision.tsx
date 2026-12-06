"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type RestoreRevisionProps = {
  documentId: string;
  revisionNumber: number;
  expectedRevisionNumber: number;
  csrfHeaderName: string;
  csrfToken: string;
  published: boolean;
};

export function RestoreRevision({
  documentId,
  revisionNumber,
  expectedRevisionNumber,
  csrfHeaderName,
  csrfToken,
  published,
}: RestoreRevisionProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  async function restore() {
    setPending(true);
    setError(undefined);
    try {
      const response = await fetch(
        `/api/workspace/documents/${encodeURIComponent(documentId)}/revisions/${revisionNumber}/restore`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", [csrfHeaderName]: csrfToken },
          body: JSON.stringify({ expectedRevisionNumber }),
        }
      );
      if (response.ok) {
        router.replace(`/workspace/write/${encodeURIComponent(documentId)}`);
        router.refresh();
        return;
      }
      setError(
        response.status === 409
          ? "다른 곳에서 글을 수정했습니다. 페이지를 새로고침하고 다시 확인하세요."
          : "이 버전을 복원하지 못했습니다."
      );
    } catch {
      setError("복원 결과를 확인하지 못했습니다. 최신 글을 확인한 뒤 다시 시도하세요.");
    }
    setPending(false);
  }

  return (
    <>
      <p>
        {published
          ? "제목·요약·본문을 복원하면 공개 글에도 바로 반영됩니다."
          : "제목·요약·본문을 이 버전으로 되돌립니다."}
      </p>
      <button type="button" onClick={() => void restore()} disabled={pending}>
        {pending ? "복원 중…" : "이 버전으로 복원"}
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
