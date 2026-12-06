"use client";

import { useEffect, useEffectEvent, useState } from "react";
import type { ReadingPage, WorkspaceReadingPath } from "../../reading-paths/types";
import type { WorkspaceDocument } from "./document-types";
import styles from "./document-assets.module.css";

type Membership = { id: string; title: string };

export function DocumentSeriesSelection({
  document,
  disabled,
  onFailure,
  onChange,
}: {
  document?: WorkspaceDocument;
  disabled: boolean;
  onFailure: (response: Response) => Promise<void>;
  onChange: (ids?: string[]) => void;
}) {
  const [page, setPage] = useState(0);
  const [list, setList] = useState<ReadingPage<WorkspaceReadingPath>>();
  const [selected, setSelected] = useState<Membership[]>([]);
  const [baseline, setBaseline] = useState<Membership[]>([]);
  const [loaded, setLoaded] = useState(!document);
  const [loadError, setLoadError] = useState(false);
  const [listError, setListError] = useState(false);
  const [reload, setReload] = useState(0);
  const onLoadFailure = useEffectEvent(onFailure);
  const documentId = document?.id;

  useEffect(() => {
    if (!documentId) return;
    const controller = new AbortController();
    void fetch(`/api/workspace/documents/${documentId}/series`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          await onLoadFailure(response);
          throw new Error();
        }
        const saved = (await response.json()) as Membership[];
        if (controller.signal.aborted) return;
        setBaseline(saved);
        setSelected(saved);
        setLoaded(true);
        setLoadError(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      });
    return () => controller.abort();
  }, [documentId, reload]);

  useEffect(() => {
    const controller = new AbortController();
    void fetch(`/api/workspace/reading-paths?page=${page}&size=20`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          await onLoadFailure(response);
          throw new Error();
        }
        const result = (await response.json()) as ReadingPage<WorkspaceReadingPath>;
        if (controller.signal.aborted) return;
        setList(result);
        setListError(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setListError(true);
      });
    return () => controller.abort();
  }, [page, reload]);

  function update(next: Membership[]) {
    setSelected(next);
    const same =
      next.length === baseline.length &&
      next.every((item) => baseline.some((x) => x.id === item.id));
    onChange(same ? undefined : next.map((item) => item.id));
  }

  const locked = disabled || !loaded;
  return (
    <section className={styles.assets} aria-label="시리즈 선택">
      <h2>시리즈</h2>
      {(loadError || listError) && (
        <p role="status">
          시리즈를 불러오지 못했습니다.{" "}
          <button type="button" onClick={() => setReload((value) => value + 1)}>
            시리즈 다시 조회
          </button>
        </p>
      )}
      <label>
        추가할 시리즈
        <select
          value=""
          disabled={locked || !list || list.page !== page}
          onChange={(event) => {
            const match = list?.items.find((item) => item.id === event.target.value);
            if (match) update([...selected, { id: match.id, title: match.title }]);
          }}
        >
          <option value="">시리즈를 선택하세요</option>
          {list?.items
            .filter((item) => !item.archived && !selected.some((entry) => entry.id === item.id))
            .map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
        </select>
      </label>
      {list && list.totalPages > 1 && (
        <nav aria-label="시리즈 선택 페이지">
          <button type="button" disabled={locked || page === 0} onClick={() => setPage(page - 1)}>
            이전
          </button>
          <button
            type="button"
            disabled={locked || page + 1 >= list.totalPages}
            onClick={() => setPage(page + 1)}
          >
            다음
          </button>
        </nav>
      )}
      <ul>
        {selected.map((entry) => (
          <li key={entry.id}>
            {entry.title}{" "}
            <button
              type="button"
              disabled={locked}
              aria-label={`${entry.title}에서 제거`}
              onClick={() => update(selected.filter((item) => item.id !== entry.id))}
            >
              제거
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
