"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  createContext,
  useContext,
} from "react";
import Link from "next/link";
import { PublicLink } from "../../public-link";
import { useRouter } from "next/navigation";

import type { OwnerSession } from "../session-state";
import {
  errorMessage,
  workspaceErrorCode,
  type PageResponse,
  type RevisionSummary,
  type WorkspaceDocument,
} from "./document-types";
import styles from "./documents.module.css";
import { RevisionHistory } from "./revision-history";
import { MarkdownToolbar } from "./markdown-toolbar";
import { AuthoringPreview } from "./authoring-preview";
import { DocumentAssets } from "./document-assets";
import { DocumentRelations } from "./document-relations";
import { DocumentVisuals } from "./document-visuals";
import { DocumentPublicationConnections } from "./document-publication-connections";
import { DocumentSeriesSelection } from "./document-series-selection";
import { DocumentTags } from "./document-tags";

import {
  clearRecovery,
  ownerRecoveryPrefix,
  readRecovery,
  recoveryKey,
  RECOVERY_LOGOUT,
  type DraftValues as FormValues,
  type RecoveryCopy,
} from "./draft-recovery";

export function documentFormFingerprint(values: FormValues): string {
  const { changeReason: ignoredChangeReason, ...editorialValues } = values;
  void ignoredChangeReason;
  return JSON.stringify(editorialValues);
}

export function shouldBlockDirtyNavigation(
  dirty: boolean,
  navigationAllowed: boolean,
  confirmed: boolean
): boolean {
  return dirty && !navigationAllowed && !confirmed;
}

const HISTORY_GUARD_KEY = "knowledgeOsEditorGuard";

export function isEditorHistoryGuard(state: unknown): boolean {
  return (
    typeof state === "object" &&
    state !== null &&
    (state as Record<string, unknown>)[HISTORY_GUARD_KEY] === true
  );
}

function initialValues(document?: WorkspaceDocument): FormValues {
  return {
    type: document?.type ?? "KNOWLEDGE",
    title: document?.title ?? "",
    summary: document?.summary ?? "",
    contentMarkdown: document?.contentMarkdown ?? "",
    lifecycle: document?.lifecycle ?? "DRAFT",
    knowledgeMaturity: document?.knowledgeMaturity ?? "",
    articleSection: document?.articleSection ?? "JOURNAL",
    changeReason: "",
  };
}

const subscribeToHydration = () => () => {};

const ExpandedEditorSettings = createContext(false);

export function DocumentEditor({
  owner,
  document,
  revisionPage,
  blogMode = false,
}: {
  owner: OwnerSession;
  document?: WorkspaceDocument;
  revisionPage?: PageResponse<RevisionSummary>;
  blogMode?: boolean;
}) {
  const router = useRouter();
  const markdownInput = useRef<HTMLTextAreaElement>(null);
  const hydrated = useSyncExternalStore(
    subscribeToHydration,
    () => true,
    () => false
  );
  const [settingsExpanded, setSettingsExpanded] = useState(false);
  const [session, setSession] = useState(owner);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [pendingRelated, setPendingRelated] = useState<string[]>();
  const [pendingPrerequisites, setPendingPrerequisites] = useState<string[]>();
  const [pendingVisuals, setPendingVisuals] = useState<string[]>();
  const [pendingTags, setPendingTags] = useState<string[]>();
  const [pendingSeries, setPendingSeries] = useState<string[]>();
  const [metadataReset, setMetadataReset] = useState(0);
  const [linksReset, setLinksReset] = useState(0);
  const [latestDocument, setLatestDocument] = useState<WorkspaceDocument>();
  const [recoveryEnabled, setRecoveryEnabled] = useState(false);
  const [recoveryCopy, setRecoveryCopy] = useState<RecoveryCopy>();
  const [recoveryWarning, setRecoveryWarning] = useState<string>();
  const draftKey = recoveryKey(owner, document?.id);
  const [currentDocument, setCurrentDocument] = useState(document);
  const [values, setValues] = useState<FormValues>(() => initialValues(document));
  const [baseline, setBaseline] = useState(() => documentFormFingerprint(initialValues(document)));
  const [message, setMessage] = useState<string>();
  const [pending, setPending] = useState(false);
  const saveInFlight = useRef(false);
  const preparationInFlight = useRef(false);
  const [createUncertain, setCreateUncertain] = useState(false);
  const [writingPreview, setWritingPreview] = useState(false);
  const [publicationSlug, setPublicationSlug] = useState(document?.slug ?? "");

  const navigationAllowed = useRef(false);
  const dirtyRef = useRef(false);
  const historyGuardArmed = useRef(false);
  const restoringHistoryGuard = useRef(false);
  const linksDirty = [
    pendingTags,
    pendingRelated,
    pendingPrerequisites,
    pendingVisuals,
    pendingSeries,
  ].some((value) => value !== undefined);
  const bodyDirty = useMemo(() => documentFormFingerprint(values) !== baseline, [baseline, values]);
  const dirty = bodyDirty || linksDirty;

  useEffect(() => {
    let frame: number | undefined;
    try {
      clearRecovery(window.sessionStorage, ownerRecoveryPrefix(owner));
      const stored = readRecovery(window.sessionStorage, draftKey);
      if (document?.lifecycle === "ARCHIVED") window.sessionStorage.removeItem(draftKey);
      else frame = window.requestAnimationFrame(() => setRecoveryCopy(stored));
    } catch {
      frame = window.requestAnimationFrame(() =>
        setRecoveryWarning(
          "Tab recovery storage is unavailable. Keep this page open or download your Markdown."
        )
      );
    }
    function onLogout() {
      try {
        clearRecovery(window.sessionStorage);
      } catch {
        /* No storage access. */
      }
      setRecoveryEnabled(false);
      setRecoveryCopy(undefined);
      setValues(initialValues());
      setBaseline(documentFormFingerprint(initialValues()));
      setSessionExpired(true);
      navigationAllowed.current = true;
      router.replace("/login");
    }
    window.addEventListener(RECOVERY_LOGOUT, onLogout);
    return () => {
      if (frame !== undefined) window.cancelAnimationFrame(frame);
      window.removeEventListener(RECOVERY_LOGOUT, onLogout);
    };
  }, [draftKey, owner, document?.lifecycle, router]);

  useEffect(() => {
    if (!recoveryEnabled) return;
    let frame: number | undefined;
    try {
      if (dirty)
        window.sessionStorage.setItem(
          draftKey,
          JSON.stringify({
            version: 1,
            revision: currentDocument?.currentRevisionNumber ?? null,
            values,
          })
        );
      else window.sessionStorage.removeItem(draftKey);
    } catch {
      frame = window.requestAnimationFrame(() =>
        setRecoveryWarning(
          "Could not save the tab recovery copy. Download your Markdown before leaving."
        )
      );
    }
    return () => {
      if (frame !== undefined) window.cancelAnimationFrame(frame);
    };
  }, [currentDocument?.currentRevisionNumber, dirty, draftKey, recoveryEnabled, values]);

  function discardRecovery() {
    try {
      window.sessionStorage.removeItem(draftKey);
    } catch {
      setRecoveryWarning("Could not clear tab storage. Close this tab to end its session.");
    }
    setRecoveryEnabled(false);
    setRecoveryCopy(undefined);
  }

  useEffect(() => {
    dirtyRef.current = dirty;
    if (dirty && !navigationAllowed.current && !historyGuardArmed.current) {
      window.history.pushState(
        { ...window.history.state, [HISTORY_GUARD_KEY]: true },
        "",
        window.location.href
      );
      historyGuardArmed.current = true;
    }
  }, [dirty]);

  useEffect(() => {
    historyGuardArmed.current = isEditorHistoryGuard(window.history.state);

    function guardHistoryNavigation() {
      if (restoringHistoryGuard.current) {
        restoringHistoryGuard.current = false;
        historyGuardArmed.current = true;
        return;
      }
      if (!historyGuardArmed.current) return;

      historyGuardArmed.current = false;
      const confirmed =
        navigationAllowed.current ||
        !dirtyRef.current ||
        window.confirm("저장하지 않은 변경을 버리고 이동할까요?");
      if (confirmed) {
        if (dirtyRef.current) {
          try {
            window.sessionStorage.removeItem(draftKey);
          } catch {
            /* Storage unavailable. */
          }
        }
        navigationAllowed.current = true;
        window.history.back();
      } else {
        restoringHistoryGuard.current = true;
        window.history.forward();
      }
    }

    window.addEventListener("popstate", guardHistoryNavigation);
    return () => window.removeEventListener("popstate", guardHistoryNavigation);
  }, [draftKey]);

  useEffect(() => {
    function warn(event: BeforeUnloadEvent) {
      if (dirty && !navigationAllowed.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function confirmClientNavigation(event: { preventDefault: () => void }) {
    const confirmed =
      !dirty ||
      navigationAllowed.current ||
      window.confirm("저장하지 않은 변경을 버리고 이동할까요?");
    if (shouldBlockDirtyNavigation(dirty, navigationAllowed.current, confirmed)) {
      event.preventDefault();
    } else if (confirmed && dirty) {
      discardRecovery();
      navigationAllowed.current = true;
    }
  }

  function set<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setValues((previous) => ({ ...previous, [key]: value }));
    setMessage(undefined);
  }

  function openEditorTool(id: string) {
    const element = window.document.getElementById(id);
    let parent = element;
    while (parent && parent !== markdownInput.current?.form) {
      if (parent instanceof HTMLDetailsElement) parent.open = true;
      parent = parent.parentElement;
    }
    element?.scrollIntoView({ block: "start", behavior: "smooth" });
  }

  function insertImage(markdown: string) {
    const input = markdownInput.current;
    const start = input?.selectionStart ?? values.contentMarkdown.length;
    const end = input?.selectionEnd ?? start;
    const next =
      values.contentMarkdown.slice(0, start) + markdown + values.contentMarkdown.slice(end);
    if (next.length > 200000) {
      setMessage(
        "Image insertion would exceed the Markdown length limit. Your draft is unchanged."
      );
      return;
    }
    set("contentMarkdown", next);
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(start, start + markdown.length);
    });
  }

  async function handleFailure(response: Response) {
    if (response.status === 401) {
      setSessionExpired(true);
      setMessage(
        "Your session expired. Your edits remain here. Sign in in a new tab, then check the session."
      );
      return;
    }
    const code = await workspaceErrorCode(response);
    if (code === "CSRF_TOKEN_INVALID") {
      setSessionExpired(true);
      setMessage(
        "Your session token changed. Check the session before retrying; your edits remain here."
      );
      return;
    }
    if (code === "STALE_DOCUMENT_REVISION") {
      setConflict(true);
      setLatestDocument(undefined);
    }
    setMessage(errorMessage(code));
  }

  async function save(
    event?: React.FormEvent<HTMLFormElement>,
    navigate = true,
    keepPending = false
  ) {
    event?.preventDefault();
    if (sessionExpired || conflict || createUncertain || saveInFlight.current) return;
    saveInFlight.current = true;
    setPending(true);
    setMessage(undefined);
    const isCreate = currentDocument === undefined;
    const links = linksDirty
      ? {
          tags: pendingTags,
          relatedArticleIds: pendingRelated,
          prerequisiteArticleIds: pendingPrerequisites,
          visualIds: pendingVisuals,
          seriesIds: pendingSeries,
        }
      : undefined;
    const payload = isCreate
      ? {
          type: values.type,
          title: values.title,
          summary: values.summary || null,
          contentMarkdown: values.contentMarkdown,
          links,
          articleSection: values.type === "KNOWLEDGE" ? (values.articleSection ?? "JOURNAL") : null,
        }
      : {
          expectedRevisionNumber: currentDocument.currentRevisionNumber,
          title: values.title,
          summary: values.summary || null,
          contentMarkdown: values.contentMarkdown,
          lifecycle: values.lifecycle,
          links,
          articleSection: values.type === "KNOWLEDGE" ? (values.articleSection ?? "JOURNAL") : null,
          changeReason: values.changeReason || null,
        };
    try {
      const response = await fetch(
        isCreate ? "/api/workspace/documents" : `/api/workspace/documents/${currentDocument.id}`,
        {
          method: isCreate ? "POST" : "PUT",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
            [session.csrfHeaderName]: session.csrfToken,
          },
          body: JSON.stringify(payload),
        }
      );
      if (response.status >= 500 || response.status === 408) {
        throw new Error("Save result is uncertain");
      }
      if (!response.ok) {
        await handleFailure(response);
        return;
      }
      const saved = (await response.json()) as WorkspaceDocument;
      if (!saved.id || !Number.isInteger(saved.currentRevisionNumber))
        throw new Error("Invalid save response");
      discardRecovery();
      const revisionAppended =
        currentDocument === undefined ||
        saved.currentRevisionNumber > currentDocument.currentRevisionNumber;
      const nextValues = initialValues(saved);
      setCurrentDocument(saved);
      setValues(nextValues);
      setBaseline(documentFormFingerprint(nextValues));
      if (linksDirty) {
        setPendingTags(undefined);
        setPendingRelated(undefined);
        setPendingPrerequisites(undefined);
        setPendingVisuals(undefined);
        setPendingSeries(undefined);
        setLinksReset((value) => value + 1);
      }
      setMessage(
        revisionAppended
          ? `본문을 저장했습니다. (버전 ${saved.currentRevisionNumber})`
          : "본문 변경이 없어 새 버전을 저장하지 않았습니다."
      );
      if (navigate && isCreate) {
        navigationAllowed.current = true;
        router.push(`/workspace/${blogMode ? "write" : "documents"}/${saved.id}`);
      } else if (navigate && !isCreate && revisionAppended) {
        router.refresh();
      }
      return saved;
    } catch {
      if (isCreate) setCreateUncertain(true);
      setMessage(
        isCreate
          ? "저장 응답을 확인하지 못했습니다. 원고는 남아 있습니다. 글 관리에서 생성 여부를 확인한 뒤 이어 쓰세요."
          : "저장 결과를 확인하지 못했습니다. 원고는 남아 있습니다. 최신 글과 비교한 뒤 다시 저장하세요."
      );
      if (!isCreate) {
        setConflict(true);
        setLatestDocument(undefined);
      }
    } finally {
      saveInFlight.current = false;
      if (!keepPending) setPending(false);
    }
  }

  async function changePublication(action: "publish" | "unpublish") {
    if (pending || preparationInFlight.current || sessionExpired || conflict || createUncertain) {
      return;
    }
    if (action === "unpublish" && (dirty || !window.confirm("이 글의 공개를 중단할까요?"))) {
      return;
    }
    const slugInput = publicationSlug.trim();
    if (action === "publish" && (!values.title.trim() || !values.contentMarkdown.trim())) {
      setMessage("제목과 본문을 입력한 뒤 발행하세요.");
      return;
    }
    preparationInFlight.current = true;
    setPending(true);
    setMessage(undefined);
    try {
      const target =
        action === "publish" && (!currentDocument || bodyDirty || linksDirty)
          ? await save(undefined, false, true)
          : currentDocument;
      if (!target) return;
      const body = {
        expectedRevisionNumber: target.currentRevisionNumber,
        changeReason: values.changeReason || null,
        ...(action === "publish"
          ? { slug: target.slug || slugInput || `post-${target.id}`, visibility: "PUBLIC" }
          : {}),
      };
      const response = await fetch(`/api/workspace/documents/${target.id}/${action}`, {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          [session.csrfHeaderName]: session.csrfToken,
        },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        await handleFailure(response);
        return;
      }
      const updated = (await response.json()) as WorkspaceDocument;
      if (updated.id !== target.id || !Number.isInteger(updated.currentRevisionNumber)) {
        throw new Error("Invalid publication response");
      }
      discardRecovery();
      setCurrentDocument(updated);
      setValues(initialValues(updated));
      setBaseline(documentFormFingerprint(initialValues(updated)));
      setPublicationSlug(updated.slug ?? "");
      setMessage(action === "publish" ? "글을 발행했습니다." : "글 공개를 중단했습니다.");
      if (!currentDocument) {
        navigationAllowed.current = true;
        router.replace(`/workspace/${blogMode ? "write" : "documents"}/${updated.id}`);
      }
      router.refresh();
    } catch {
      setMessage("공개 상태를 확인하지 못했습니다. 최신 글을 불러온 뒤 다시 시도하세요.");
      setConflict(true);
      setLatestDocument(undefined);
    } finally {
      preparationInFlight.current = false;
      setPending(false);
    }
  }

  async function checkSession() {
    setPending(true);
    try {
      const response = await fetch("/api/workspace/owner", {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!response.ok) {
        await handleFailure(response);
        return;
      }
      const refreshed = (await response.json()) as OwnerSession;
      if (refreshed.provider !== owner.provider || refreshed.providerId !== owner.providerId) {
        discardRecovery();
        try {
          clearRecovery(window.sessionStorage);
        } catch {
          /* Storage unavailable. */
        }
        setValues(initialValues());
        setBaseline(documentFormFingerprint(initialValues()));
        setSessionExpired(true);
        navigationAllowed.current = true;
        router.replace("/login?error=denied");
        return;
      }
      setSession(refreshed);
      setSessionExpired(false);
      setMessage("Session restored. Review your draft and save when ready.");
    } catch {
      setMessage("Could not check the session. Your edits remain here.");
    } finally {
      setPending(false);
    }
  }

  async function loadLatest() {
    if (!currentDocument) return;
    setPending(true);
    try {
      const response = await fetch(`/api/workspace/documents/${currentDocument.id}`, {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!response.ok) {
        await handleFailure(response);
        return;
      }
      setLatestDocument((await response.json()) as WorkspaceDocument);
    } catch {
      setMessage("Could not load the latest revision. Your edits remain here.");
    } finally {
      setPending(false);
    }
  }

  function applyLatest(keepDraft: boolean) {
    if (!latestDocument) return;
    setCurrentDocument(latestDocument);
    setBaseline(documentFormFingerprint(initialValues(latestDocument)));
    if (!keepDraft) {
      setValues(initialValues(latestDocument));
      setMetadataReset((value) => value + 1);
      setPendingTags(undefined);
      setPendingSeries(undefined);
      setPendingVisuals(undefined);
      setPendingRelated(undefined);
      setPendingPrerequisites(undefined);
      discardRecovery();
    } else
      setValues((draft) => ({
        ...draft,
        type: latestDocument.type,
        lifecycle: latestDocument.lifecycle,
      }));
    setConflict(false);
    setLatestDocument(undefined);
    setMessage(
      keepDraft
        ? "Your draft is retained against the latest revision. Save explicitly to replace its editable content."
        : "Latest revision loaded. Your previous edits were discarded."
    );
  }

  function downloadMarkdown() {
    const url = URL.createObjectURL(
      new Blob([values.contentMarkdown], { type: "text/markdown;charset=utf-8" })
    );
    const link = window.document.createElement("a");
    link.href = url;
    link.download = "private-draft.md";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const archived = currentDocument?.lifecycle === "ARCHIVED";
  const published = currentDocument?.lifecycle === "PUBLISHED";
  const legacyNote = currentDocument?.type === "NOTE";
  const contentEditable = !archived && !legacyNote;
  const editingDisabled = !contentEditable || pending;

  return (
    <ExpandedEditorSettings.Provider value={settingsExpanded}>
      <fieldset
        className={styles.editor}
        aria-labelledby="document-heading"
        disabled={!hydrated || pending}
      >
        <header className={styles.header}>
          <div>
            <Link
              className={styles.backLink}
              href="/workspace"
              onNavigate={confirmClientNavigation}
            >
              {blogMode ? "← 글 관리" : "← Documents"}
            </Link>
            <p className={styles.eyebrow}>
              {currentDocument ? `버전 ${currentDocument.currentRevisionNumber}` : "비공개 초안"}
            </p>
            <h1 id="document-heading">{currentDocument?.title || "새 글 작성"}</h1>
          </div>
          {archived && <p>이전 보관 글 · 읽기 전용</p>}
          {legacyNote && !archived && <p>이전 메모 · 읽기 전용</p>}
        </header>
        {blogMode && (
          <button
            className={styles.secondaryAction}
            type="button"
            onClick={() => setSettingsExpanded((value) => !value)}
          >
            {settingsExpanded ? "설정 접기" : "모든 설정 펼치기"}
          </button>
        )}
        {sessionExpired && (
          <section className={styles.publication} aria-label="Session recovery">
            <a href="/login" target="_blank" rel="noopener noreferrer">
              새 탭에서 다시 로그인
            </a>
            <button type="button" disabled={pending} onClick={() => void checkSession()}>
              로그인 확인 후 다시 시도
            </button>
          </section>
        )}
        {conflict && (
          <section className={styles.publication} aria-label="Revision conflict">
            <p>
              다른 곳에서 글이 수정되어 저장하지 못했습니다. 최신 글과 비교한 뒤 유지할 내용을
              선택하세요.
            </p>
            <button
              type="button"
              disabled={pending || sessionExpired}
              onClick={() => void loadLatest()}
            >
              최신 글과 비교하기
            </button>
            {latestDocument && (
              <>
                <h2>최신 버전 {latestDocument.currentRevisionNumber}</h2>
                <p>{latestDocument.title}</p>
                <p>{latestDocument.summary}</p>
                <pre className={styles.conflictText}>{latestDocument.contentMarkdown}</pre>
                <button type="button" onClick={() => applyLatest(false)}>
                  내 변경을 버리고 최신 글 사용
                </button>
                {latestDocument.lifecycle !== "ARCHIVED" && (
                  <button type="button" onClick={() => applyLatest(true)}>
                    내 변경을 유지하며 최신 버전에서 계속 작성
                  </button>
                )}
              </>
            )}
          </section>
        )}
        <form onSubmit={(event) => void save(event)} className={styles.form}>
          <label>
            제목 <span>{values.title.length}/200</span>
            <input
              value={values.title}
              maxLength={200}
              disabled={editingDisabled}
              onChange={(event) => set("title", event.target.value)}
            />
          </label>
          {values.type === "KNOWLEDGE" && (
            <label>
              글 성격
              <select
                value={values.articleSection ?? "JOURNAL"}
                disabled={editingDisabled}
                onChange={(event) =>
                  set(
                    "articleSection",
                    event.target.value === "DICTIONARY" ? "DICTIONARY" : "JOURNAL"
                  )
                }
              >
                <option value="JOURNAL">Journal · 질문과 문제를 흐름대로 설명하는 글</option>
                <option value="DICTIONARY">Dictionary · 개념과 용어를 찾아 읽는 글</option>
              </select>
            </label>
          )}
          {blogMode && (
            <div className={styles.actions} role="group" aria-label="작성 화면">
              <button
                type="button"
                aria-pressed={!writingPreview}
                onClick={() => setWritingPreview(false)}
              >
                작성
              </button>
              <button
                type="button"
                aria-pressed={writingPreview}
                onClick={() => setWritingPreview(true)}
              >
                미리보기
              </button>
            </div>
          )}
          <div hidden={blogMode && writingPreview}>
            <MarkdownToolbar
              korean={blogMode}
              inputRef={markdownInput}
              value={values.contentMarkdown}
              disabled={editingDisabled}
              onChange={(value) => set("contentMarkdown", value)}
            />
          </div>
          {blogMode && writingPreview && (
            <AuthoringPreview
              korean
              markdown={values.contentMarkdown}
              session={session}
              sessionExpired={sessionExpired}
              onSessionExpired={setSessionExpired}
            />
          )}
          <div className={styles.actions}>
            {contentEditable && (
              <button
                className={styles.primaryAction}
                type="submit"
                disabled={
                  pending ||
                  (!bodyDirty && !linksDirty) ||
                  sessionExpired ||
                  conflict ||
                  createUncertain
                }
              >
                {pending
                  ? "저장 중…"
                  : published
                    ? "수정 저장"
                    : blogMode
                      ? "임시저장"
                      : currentDocument
                        ? "본문 저장"
                        : "초안 저장"}
              </button>
            )}
            <span role="status">
              {dirty
                ? "저장하지 않은 변경이 있습니다"
                : currentDocument
                  ? published
                    ? "공개 글 · 저장한 수정은 바로 반영됩니다"
                    : "저장됨"
                  : "비공개 초안"}
            </span>
          </div>
          {blogMode && (
            <div className={styles.actions} role="group" aria-label="글 도구">
              <button type="button" onClick={() => openEditorTool("document-image-tools")}>
                이미지 첨부
              </button>
              <button type="button" onClick={() => openEditorTool("document-visual-tools")}>
                시각화 삽입
              </button>
              <a
                href="/workspace/visual-explanations/new"
                target="_blank"
                rel="noopener noreferrer"
              >
                새 시각화 만들기 ↗
              </a>
            </div>
          )}
          <EditorExtras compact={blogMode} title="그림·시각화 삽입" id="document-visual-tools">
            {values.type === "KNOWLEDGE" && (
              <DocumentVisuals
                key={`visuals:${currentDocument?.id ?? "new"}:${metadataReset}:${linksReset}`}
                document={currentDocument}
                disabled={editingDisabled || sessionExpired || conflict}
                onFailure={handleFailure}
                onChange={setPendingVisuals}
              />
            )}
          </EditorExtras>
          <EditorExtras compact={blogMode} title="분류·시리즈 및 추가 설정">
            <EditorExtras compact={blogMode} title="요약 (선택)">
              <label>
                목록 소개 <span>{values.summary.length}/1000</span>
                <textarea
                  value={values.summary}
                  maxLength={1000}
                  rows={3}
                  disabled={editingDisabled}
                  onChange={(event) => set("summary", event.target.value)}
                />
              </label>
            </EditorExtras>
            <EditorExtras compact={blogMode} title="관련 글과 먼저 읽을 글">
              <DocumentRelations
                key={`relations:${currentDocument?.id ?? "new"}:${metadataReset}:${linksReset}`}
                document={currentDocument}
                session={session}
                disabled={editingDisabled || sessionExpired || conflict}
                onFailure={handleFailure}
                onChange={setPendingRelated}
              />
              <DocumentRelations
                key={`prerequisites:${currentDocument?.id ?? "new"}:${metadataReset}:${linksReset}`}
                document={currentDocument}
                kind="prerequisite"
                session={session}
                disabled={editingDisabled || sessionExpired || conflict}
                onFailure={handleFailure}
                onChange={setPendingPrerequisites}
              />
            </EditorExtras>
            {values.type === "KNOWLEDGE" && (
              <DocumentSeriesSelection
                key={`series:${currentDocument?.id ?? "new"}:${metadataReset}:${linksReset}`}
                document={currentDocument}
                disabled={editingDisabled || sessionExpired || conflict}
                onFailure={handleFailure}
                onChange={setPendingSeries}
              />
            )}
            {!document && currentDocument && (
              <p>
                글이 저장되었습니다.{" "}
                <Link
                  onNavigate={confirmClientNavigation}
                  href={`/workspace/${blogMode ? "write" : "documents"}/${currentDocument.id}`}
                >
                  저장된 글 편집 화면 열기
                </Link>
              </p>
            )}
            <DocumentTags
              compact={blogMode}
              key={`tags:${currentDocument?.id ?? "new"}:${metadataReset}:${linksReset}`}
              document={currentDocument}
              disabled={editingDisabled || sessionExpired || conflict}
              onFailure={handleFailure}
              onChange={setPendingTags}
            />
            <EditorExtras compact={blogMode} title="이미지 첨부" id="document-image-tools">
              <DocumentAssets
                key={currentDocument?.id ?? "new"}
                documentId={currentDocument?.id}
                session={session}
                disabled={editingDisabled}
                sessionExpired={sessionExpired}
                onSessionExpired={setSessionExpired}
                onInsert={insertImage}
              />
            </EditorExtras>
            <EditorExtras compact={blogMode} title="본문 미리보기">
              <AuthoringPreview
                markdown={values.contentMarkdown}
                session={session}
                sessionExpired={sessionExpired}
                onSessionExpired={setSessionExpired}
              />
            </EditorExtras>
            {currentDocument && (
              <label>
                수정 메모 (선택)
                <input
                  value={values.changeReason}
                  maxLength={500}
                  disabled={editingDisabled}
                  placeholder="변경한 이유를 기록할 때만 입력하세요"
                  onChange={(event) => set("changeReason", event.target.value)}
                />
              </label>
            )}
          </EditorExtras>
          {message && (
            <p role="alert" className={styles.message}>
              {message}
            </p>
          )}
        </form>
        {createUncertain && (
          <p role="alert">
            저장 결과 확인이 필요합니다.{" "}
            <a href="/workspace" target="_blank" rel="noopener noreferrer">
              새 탭에서 글 관리 열기
            </a>
          </p>
        )}
        {values.type === "KNOWLEDGE" && !archived && (
          <section className={styles.publication} aria-label="글 공개">
            <h2>{published ? "현재 공개 중인 글" : "글 발행"}</h2>
            {published && currentDocument?.slug ? (
              <div className={styles.actions}>
                <PublicLink href={`/knowledge/${currentDocument.slug}`}>공개 글 보기 ↗</PublicLink>
                <button
                  className={styles.dangerAction}
                  type="button"
                  disabled={pending || dirty || sessionExpired || conflict}
                  onClick={() => void changePublication("unpublish")}
                >
                  공개 중단
                </button>
              </div>
            ) : (
              <>
                <label>
                  글 주소
                  <input
                    value={publicationSlug}
                    readOnly={Boolean(currentDocument?.slug)}
                    disabled={editingDisabled}
                    maxLength={120}
                    pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                    onChange={(event) => setPublicationSlug(event.target.value)}
                  />
                </label>
                <button
                  className={styles.primaryAction}
                  type="button"
                  disabled={
                    pending ||
                    sessionExpired ||
                    conflict ||
                    createUncertain ||
                    !values.title.trim() ||
                    !values.contentMarkdown.trim()
                  }
                  onClick={() => void changePublication("publish")}
                >
                  발행
                </button>
              </>
            )}
          </section>
        )}
        {currentDocument?.type === "KNOWLEDGE" && !archived && (
          <EditorExtras compact={blogMode} title="공개 연결">
            <DocumentPublicationConnections
              document={currentDocument}
              onFailure={handleFailure}
              onNavigate={confirmClientNavigation}
            />
          </EditorExtras>
        )}
        {contentEditable && (
          <EditorExtras compact={blogMode} title="원고 복구·내보내기">
            <section className={styles.publication} aria-label="Draft recovery">
              <h2>원고 복구</h2>
              <p>
                Edits stay on this page by default. Optional recovery uses this tab’s session
                storage, scoped to your owner and document. It is not encrypted; browser session
                restore may retain it. Save, discard or sign out to clear it. No localStorage copy
                is made.
              </p>
              <label>
                <input
                  type="checkbox"
                  checked={recoveryEnabled}
                  disabled={pending}
                  onChange={(event) => {
                    if (event.target.checked) setRecoveryEnabled(true);
                    else discardRecovery();
                  }}
                />{" "}
                Keep a recovery copy in this tab
              </label>
              {recoveryWarning && <p role="alert">{recoveryWarning}</p>}
              {recoveryCopy && (
                <div className={styles.actions}>
                  <button
                    type="button"
                    onClick={() => {
                      setValues(recoveryCopy.values);
                      setRecoveryEnabled(true);
                      if (
                        recoveryCopy.revision !== (currentDocument?.currentRevisionNumber ?? null)
                      )
                        setConflict(true);
                      setRecoveryCopy(undefined);
                    }}
                  >
                    Restore recovery copy
                  </button>
                  <button type="button" onClick={discardRecovery}>
                    Discard recovery copy
                  </button>
                </div>
              )}
              <div className={styles.actions}>
                <button type="button" onClick={downloadMarkdown}>
                  Download Markdown
                </button>
                <button
                  type="button"
                  disabled={!dirty}
                  onClick={() => {
                    if (window.confirm("저장하지 않은 원고를 버릴까요?")) {
                      setValues(initialValues(currentDocument));
                      setMetadataReset((value) => value + 1);
                      setPendingTags(undefined);
                      setPendingSeries(undefined);
                      setPendingVisuals(undefined);
                      setPendingRelated(undefined);
                      setPendingPrerequisites(undefined);
                      discardRecovery();
                    }
                  }}
                >
                  Discard unsaved draft
                </button>
              </div>
              <p>
                Downloading creates a private file on your device. Remove it yourself when no longer
                needed.
              </p>
            </section>
          </EditorExtras>
        )}
        {currentDocument && revisionPage && (
          <details>
            <summary>이전 버전 보기</summary>
            <RevisionHistory
              key={`${currentDocument.id}:${revisionPage.totalElements}:${revisionPage.items[0]?.revisionNumber ?? 0}`}
              documentId={currentDocument.id}
              initialPage={revisionPage}
              currentText={values}
              currentRevisionNumber={currentDocument.currentRevisionNumber}
              publishedRevisionNumber={currentDocument.publishedRevisionNumber}
              disabled={editingDisabled || sessionExpired || Boolean(conflict)}
              onRestore={(revision) => {
                if (editingDisabled || sessionExpired || conflict) return;
                if (
                  dirty &&
                  !window.confirm(
                    "현재 저장하지 않은 변경을 과거 내용으로 바꿀까요? 분류·연결 설정은 유지됩니다."
                  )
                )
                  return;
                setValues((current) => ({
                  ...current,
                  title: revision.title,
                  summary: revision.summary ?? "",
                  contentMarkdown: revision.contentMarkdown,
                  changeReason: `버전 ${revision.revisionNumber}의 내용을 편집 초안으로 불러옴`,
                }));
                setMessage(
                  `버전 ${revision.revisionNumber}을 편집 초안으로 불러왔습니다. 저장해야 새 버전이 생기며, 공개 글은 그대로 유지됩니다.`
                );
              }}
              onNavigate={confirmClientNavigation}
              onSessionExpired={() => {
                setSessionExpired(true);
                setMessage("Your session expired. Your draft remains here.");
              }}
            />
          </details>
        )}
      </fieldset>
    </ExpandedEditorSettings.Provider>
  );
}

function EditorExtras({
  compact,
  title,
  children,
  id,
}: {
  compact: boolean;
  title: string;
  id?: string;
  children: React.ReactNode;
}) {
  const expanded = useContext(ExpandedEditorSettings);
  return compact ? (
    <details id={id} open={expanded || undefined}>
      <summary>{title}</summary>
      {children}
    </details>
  ) : (
    <>{children}</>
  );
}
