"use client";

import { useEffect, useEffectEvent, useState } from "react";
import type { WorkspaceDocument } from "./document-types";
import styles from "./document-assets.module.css";

type Tag = { normalizedName: string; displayName: string };
type TagResponse = { tags: Tag[] };

export function DocumentTags({
  document,
  disabled,
  onFailure,
  onChange,
  compact = false,
}: {
  document?: WorkspaceDocument;
  disabled: boolean;
  onFailure: (response: Response) => Promise<void>;
  onChange: (tags?: string[]) => void;
  compact?: boolean;
}) {
  const [tags, setTags] = useState<string[]>([]);
  const [baseline, setBaseline] = useState<string[]>([]);
  const [input, setInput] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [loaded, setLoaded] = useState(!document);
  const [reload, setReload] = useState(0);
  const [catalogue, setCatalogue] = useState<Tag[]>([]);
  const handleFailure = useEffectEvent(onFailure);
  const id = document?.id;

  useEffect(() => {
    const controller = new AbortController();
    const options = { cache: "no-store", signal: controller.signal } as const;
    void fetch("/api/workspace/tags", options)
      .then(async (response) => {
        if (response.ok) setCatalogue((await response.json()) as Tag[]);
      })
      .catch(() => {});
    if (id) {
      void fetch(`/api/workspace/documents/${encodeURIComponent(id)}/tags`, options)
        .then(async (response) => {
          if (!response.ok) {
            if ([401, 403].includes(response.status)) await handleFailure(response);
            throw new Error();
          }
          const result = (await response.json()) as TagResponse;
          if (controller.signal.aborted) return;
          const names = result.tags.map((tag) => tag.displayName);
          setTags(names);
          setBaseline(names);
          setLoaded(true);
          setLoadFailed(false);
        })
        .catch(() => {
          if (!controller.signal.aborted) setLoadFailed(true);
        });
    }
    return () => controller.abort();
  }, [id, reload]);

  function update(next: string[]) {
    setTags(next);
    const same = next.length === baseline.length && next.every((tag) => baseline.includes(tag));
    onChange(same ? undefined : next);
  }

  function add(raw: string) {
    const tag = raw.trim();
    if (!tag || tags.length >= 10) return;
    if (!tags.includes(tag)) update([...tags, tag]);
    setInput("");
  }

  const disabledControl = disabled || !loaded;
  return (
    <section className={styles.assets} aria-label="Document tags">
      <h2>{compact ? "분류" : "Tags"}</h2>
      {loadFailed && (
        <p role="status">
          분류를 불러오지 못했습니다.{" "}
          <button type="button" onClick={() => setReload((value) => value + 1)}>
            다시 조회
          </button>
        </p>
      )}
      <label>
        기존 분류 선택
        <select
          value=""
          disabled={disabledControl || tags.length >= 10}
          onChange={(event) => add(event.target.value)}
        >
          <option value="">분류를 선택하세요</option>
          {catalogue.map((tag) => (
            <option key={tag.normalizedName} value={tag.displayName}>
              {tag.displayName}
            </option>
          ))}
        </select>
      </label>
      <label>
        {compact ? "새 분류" : "New tag"}
        <input
          value={input}
          maxLength={48}
          disabled={disabledControl || tags.length >= 10}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add(input);
            }
          }}
        />
      </label>
      <button
        type="button"
        disabled={disabledControl || !input.trim() || tags.length >= 10}
        onClick={() => add(input)}
      >
        {compact ? "분류 추가" : "Add tag"}
      </button>
      <ul>
        {tags.map((tag) => (
          <li key={tag}>
            {tag}{" "}
            <button
              type="button"
              aria-label={`Remove tag ${tag}`}
              disabled={disabledControl}
              onClick={() => update(tags.filter((name) => name !== tag))}
            >
              제거
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
