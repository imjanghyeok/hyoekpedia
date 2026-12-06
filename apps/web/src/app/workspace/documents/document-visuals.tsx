"use client";

import { useEffect, useEffectEvent, useState } from "react";
import type { WorkspaceDocument } from "./document-types";
import type { PublicPage } from "../../public-types";
import styles from "./document-assets.module.css";

import type { OwnedVisualSnapshot } from "../../visuals/visual-types";
type VisualLinksResponse = {
  document: WorkspaceDocument;
  visuals: OwnedVisualSnapshot[];
};
const identity = (visuals: OwnedVisualSnapshot[]) =>
  visuals.map((visual) => visual.snapshotId).join(",");

export function DocumentVisuals({
  document,
  disabled,
  onFailure,
  onChange,
}: {
  document?: WorkspaceDocument;
  disabled: boolean;
  onFailure: (response: Response) => Promise<void>;
  onChange: (selection?: string[]) => void;
}) {
  const [selected, setSelected] = useState<OwnedVisualSnapshot[]>([]);
  const [baseline, setBaseline] = useState("");
  const [loaded, setLoaded] = useState(!document);
  const [reload, setReload] = useState(0);
  const [message, setMessage] = useState<string>();
  const [search, setSearch] = useState({ page: 0, request: 0 });
  const [candidates, setCandidates] = useState<PublicPage<OwnedVisualSnapshot>>();
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const id = document?.id;
  const dirty = identity(selected) !== baseline;
  const handleFailure = useEffectEvent((response: Response) => onFailure(response));

  useEffect(() => {
    onChange(dirty ? selected.map((item) => item.snapshotId) : undefined);
  }, [dirty, onChange, selected]);
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    void fetch(`/api/workspace/documents/${id}/visuals`, {
      cache: "no-store",
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]),
    })
      .then(async (response) => {
        if (!response.ok) {
          if (!controller.signal.aborted && (response.status === 401 || response.status === 403))
            await handleFailure(response);
          throw new Error();
        }
        const result = (await response.json()) as VisualLinksResponse;
        if (controller.signal.aborted) return;
        setSelected(result.visuals);
        setBaseline(identity(result.visuals));
        setLoaded(true);
        setMessage(undefined);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setMessage("Could not load Visual links. Your document is unchanged.");
      });
    return () => controller.abort();
  }, [id, reload]);

  useEffect(() => {
    const controller = new AbortController();
    const parameters = new URLSearchParams({
      page: String(search.page),
      size: "10",
    });
    void fetch(`/api/workspace/visual-publications/candidates?${parameters}`, {
      cache: "no-store",
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]),
    })
      .then(async (response) => {
        if (!response.ok) {
          if (!controller.signal.aborted && (response.status === 401 || response.status === 403))
            await handleFailure(response);
          throw new Error();
        }
        const result = (await response.json()) as PublicPage<OwnedVisualSnapshot>;
        if (!controller.signal.aborted) {
          setCandidates(result);
          setSearchError(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setSearchError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setSearching(false);
      });
    return () => controller.abort();
  }, [search]);

  function find(page: number) {
    setSearching(true);
    setCandidates(undefined);
    setSearchError(false);
    setSearch((current) => ({ page, request: current.request + 1 }));
  }

  function move(index: number, offset: number) {
    setSelected((current) => {
      const updated = [...current];
      [updated[index], updated[index + offset]] = [updated[index + offset], updated[index]];
      return updated;
    });
  }

  const locked = disabled || !loaded;
  return (
    <section className={styles.assets} aria-label="Document visuals">
      <h2>Document visuals</h2>
      <p>
        <a href="/workspace/visual-explanations" target="_blank" rel="noopener noreferrer">
          Manage visual projects in a new tab
        </a>
      </p>
      <p>글에 넣을 그림을 순서대로 선택하세요. 변경은 글을 저장할 때 반영됩니다.</p>
      {!loaded && (
        <button type="button" disabled={disabled} onClick={() => setReload((value) => value + 1)}>
          Retry loading Visual links
        </button>
      )}
      {selected.length === 0 && <p>No Visuals selected.</p>}
      <ol aria-label="Selected Visuals">
        {selected.map((item, index) => (
          <li key={item.snapshotId}>
            <span>
              {item.title} (그림 {item.snapshotId.slice(0, 8)},{" "}
              {item.eligible ? "사용 가능" : "철회됨"})
            </span>
            <button
              type="button"
              disabled={locked || index === 0}
              aria-label={`Move visual ${item.title} ${item.snapshotId.slice(0, 8)} up`}
              onClick={() => move(index, -1)}
            >
              Up
            </button>
            <button
              type="button"
              disabled={locked || index === selected.length - 1}
              aria-label={`Move visual ${item.title} ${item.snapshotId.slice(0, 8)} down`}
              onClick={() => move(index, 1)}
            >
              Down
            </button>
            <button
              type="button"
              disabled={locked}
              aria-label={`Remove Visual ${item.title} ${item.snapshotId.slice(0, 8)}`}
              onClick={() =>
                setSelected((current) =>
                  current.filter((candidate) => candidate.snapshotId !== item.snapshotId)
                )
              }
            >
              Remove
            </button>
          </li>
        ))}
      </ol>
      <button type="button" disabled={disabled || searching} onClick={() => find(0)}>
        저장된 그림 새로고침
      </button>
      {searching && <p role="status">Finding Visuals…</p>}
      {searchError && (
        <p role="status">
          Could not load candidates. Search again to retry; your selections remain here.
        </p>
      )}
      {candidates && (
        <>
          {candidates.items.length === 0 && (
            <p>저장된 그림이 없습니다. 그림 편집기에서 그림을 저장하세요.</p>
          )}
          <ul aria-label="Visual candidates">
            {candidates.items.map((item) => (
              <li key={item.snapshotId}>
                <span>
                  {item.title} (그림 {item.snapshotId.slice(0, 8)},{" "}
                  {item.eligible ? "사용 가능" : "철회됨"})
                </span>
                <button
                  type="button"
                  disabled={
                    locked ||
                    selected.length >= 10 ||
                    selected.some((candidate) => candidate.snapshotId === item.snapshotId)
                  }
                  aria-label={`Add Visual ${item.title} ${item.snapshotId.slice(0, 8)}`}
                  onClick={() => setSelected((current) => [...current, item])}
                >
                  Add
                </button>
              </li>
            ))}
          </ul>
          {candidates.totalPages > 1 && (
            <nav aria-label="Visual candidate pages">
              <button
                type="button"
                disabled={disabled || searching || candidates.page === 0}
                onClick={() => find(candidates.page - 1)}
              >
                Previous candidates
              </button>
              <span>
                Page {candidates.page + 1} of {candidates.totalPages}
              </span>
              <button
                type="button"
                disabled={disabled || searching || candidates.page + 1 >= candidates.totalPages}
                onClick={() => find(candidates.page + 1)}
              >
                Next candidates
              </button>
            </nav>
          )}
        </>
      )}
      {message && <p role="status">{message}</p>}
      {dirty && <p>그림 연결 변경은 글 저장에 포함됩니다.</p>}
    </section>
  );
}
