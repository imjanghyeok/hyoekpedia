"use client";

import { useEffect, useEffectEvent, useState } from "react";
import type { OwnerSession } from "../session-state";
import type { WorkspaceDocument } from "./document-types";
import type { PublicPage } from "../../public-types";
import styles from "./document-assets.module.css";
import { ConnectionAnalysis } from "./connection-analysis";

type RelatedDocument = Pick<
  WorkspaceDocument,
  "id" | "title" | "slug" | "lifecycle" | "visibility"
>;
type RelationResponse =
  { relatedDocuments: RelatedDocument[] } | { prerequisites: RelatedDocument[] };
const identity = (documents: RelatedDocument[]) =>
  documents.map((document) => document.id).join(",");

export function DocumentRelations({
  document,
  kind = "related",
  session,
  disabled,
  onFailure,
  onChange,
}: {
  document?: WorkspaceDocument;
  kind?: "related" | "prerequisite";
  session: OwnerSession;
  disabled: boolean;
  onFailure: (response: Response) => Promise<void>;
  onChange: (selection?: string[]) => void;
}) {
  const [selected, setSelected] = useState<RelatedDocument[]>([]);
  const [baseline, setBaseline] = useState("");
  const [loaded, setLoaded] = useState(!document);
  const [reload, setReload] = useState(0);
  const [message, setMessage] = useState<string>();
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState({ query: "", page: 0, request: 0 });
  const [candidates, setCandidates] = useState<PublicPage<RelatedDocument>>();
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const id = document?.id;
  const isPrerequisite = kind === "prerequisite";
  const heading = isPrerequisite ? "Prerequisite knowledge" : "Related documents";
  const limit = isPrerequisite ? 20 : 6;
  const endpoint = isPrerequisite ? "prerequisites" : "related";
  const dirty = identity(selected) !== baseline;
  const handleFailure = useEffectEvent((response: Response) => onFailure(response));

  useEffect(() => {
    onChange(dirty ? selected.map((item) => item.id) : undefined);
  }, [dirty, onChange, selected]);
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    void fetch(`/api/workspace/documents/${id}/${endpoint}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          if (!controller.signal.aborted && (response.status === 401 || response.status === 403))
            await handleFailure(response);
          throw new Error();
        }
        const result = (await response.json()) as RelationResponse;
        if (controller.signal.aborted) return;
        const articles = "prerequisites" in result ? result.prerequisites : result.relatedDocuments;
        setSelected(articles);
        setBaseline(identity(articles));
        setLoaded(true);
        setMessage(undefined);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setMessage("Could not load related links. Your document is unchanged.");
      });
    return () => controller.abort();
  }, [endpoint, id, reload]);

  useEffect(() => {
    const controller = new AbortController();
    const parameters = new URLSearchParams({
      q: search.query,
      page: String(search.page),
      size: "10",
    });
    const endpoint = id
      ? `/api/workspace/documents/${id}/related-candidates`
      : "/api/workspace/documents";
    void fetch(`${endpoint}?${parameters}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          if (!controller.signal.aborted && (response.status === 401 || response.status === 403))
            await handleFailure(response);
          throw new Error();
        }
        const result = (await response.json()) as PublicPage<RelatedDocument>;
        if (!controller.signal.aborted) {
          setCandidates(
            id ? result : { ...result, items: result.items.filter((item) => item.slug) }
          );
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
  }, [id, search]);

  function find(page: number, value = query) {
    setSearching(true);
    setCandidates(undefined);
    setSearchError(false);
    setSearch((current) => ({ query: value.trim(), page, request: current.request + 1 }));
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
    <section className={styles.assets} aria-label={heading}>
      <h2>{heading}</h2>
      {document && !isPrerequisite && (
        <ConnectionAnalysis
          id={document.id}
          session={session}
          dirty={dirty}
          disabled={disabled}
          onReload={() => setReload((value) => value + 1)}
        />
      )}
      <p>
        {isPrerequisite
          ? "Choose the articles readers should read first."
          : "Choose related articles in reading order."}
        {" Only currently public articles appear to readers."}
      </p>
      {!loaded && (
        <button type="button" disabled={disabled} onClick={() => setReload((value) => value + 1)}>
          Retry loading {kind} links
        </button>
      )}
      {selected.length === 0 && <p>No {kind} articles selected.</p>}
      <ol aria-label={`Selected ${kind} articles`}>
        {selected.map((item, index) => (
          <li key={item.id}>
            <span>
              {item.title} ({item.lifecycle}, {item.visibility})
            </span>
            <button
              type="button"
              disabled={locked || index === 0}
              aria-label={`Move ${item.title} up`}
              onClick={() => move(index, -1)}
            >
              Up
            </button>
            <button
              type="button"
              disabled={locked || index === selected.length - 1}
              aria-label={`Move ${item.title} down`}
              onClick={() => move(index, 1)}
            >
              Down
            </button>
            <button
              type="button"
              disabled={locked}
              aria-label={`Remove ${kind} ${item.title}`}
              onClick={() =>
                setSelected((current) => current.filter((candidate) => candidate.id !== item.id))
              }
            >
              Remove
            </button>
          </li>
        ))}
      </ol>
      <label>
        Find {kind} articles
        <input
          value={query}
          maxLength={200}
          disabled={disabled}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              find(0);
            }
          }}
        />
      </label>
      <button type="button" disabled={disabled || searching} onClick={() => find(0)}>
        Search {kind} articles
      </button>
      {searching && <p role="status">Finding articles…</p>}
      {searchError && (
        <p role="status">
          Could not load candidates. Search again to retry; your selections remain here.
        </p>
      )}
      {candidates && (
        <>
          {candidates.items.length === 0 && <p>No matching articles with a saved public slug.</p>}
          <ul aria-label="Related article candidates">
            {candidates.items.map((item) => (
              <li key={item.id}>
                <span>
                  {item.title} ({item.lifecycle}, {item.visibility})
                </span>
                <button
                  type="button"
                  disabled={
                    locked ||
                    selected.length >= limit ||
                    selected.some((candidate) => candidate.id === item.id)
                  }
                  aria-label={`Add ${kind} ${item.title}`}
                  onClick={() => setSelected((current) => [...current, item])}
                >
                  Add
                </button>
              </li>
            ))}
          </ul>
          {candidates.totalPages > 1 && (
            <nav aria-label="Related candidate pages">
              <button
                type="button"
                disabled={disabled || searching || candidates.page === 0}
                onClick={() => find(candidates.page - 1, search.query)}
              >
                Previous candidates
              </button>
              <span>
                Page {candidates.page + 1} of {candidates.totalPages}
              </span>
              <button
                type="button"
                disabled={disabled || searching || candidates.page + 1 >= candidates.totalPages}
                onClick={() => find(candidates.page + 1, search.query)}
              >
                Next candidates
              </button>
            </nav>
          )}
        </>
      )}
      {message && <p role="status">{message}</p>}
      {dirty && <p>관련 글 변경은 글 저장에 포함됩니다.</p>}
    </section>
  );
}
