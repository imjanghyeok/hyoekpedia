"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import type { OwnerSession } from "../session-state";
import styles from "./document-assets.module.css";

export type DocumentAsset = {
  id: string;
  documentId: string;
  contentType: string;
  byteSize: number;
  width: number;
  height: number;
  markdown: string;
  previewUrl: string;
};

export function assetMarkdown(id: string, alternative: string) {
  const escaped = alternative
    .replace(/\\/g, "\\\\")
    .replace(/\[/g, "\\[")
    .replace(/\]/g, "\\]")
    .replace(/[\r\n]+/g, " ");
  return `![${escaped}](asset:${id})`;
}

const errors: Record<string, string> = {
  ASSET_INVALID_IMAGE:
    "Use a valid PNG or JPEG image. Other formats and malformed files are rejected.",
  ASSET_LIMIT_EXCEEDED:
    "Image limit exceeded: at most 5 MiB, 4096 pixels per side, 12 megapixels, and 50 images per document.",
  ASSET_IN_USE:
    "This image is referenced by the saved working draft or active public version. Remove that reference and save or republish before deleting.",
  ASSET_NOT_FOUND: "This image is no longer available. Reload the image list.",
};

export function DocumentAssets({
  documentId,
  session,
  disabled,
  sessionExpired,
  onSessionExpired,
  onInsert,
}: {
  documentId?: string;
  session: OwnerSession;
  disabled: boolean;
  sessionExpired: boolean;
  onSessionExpired: (expired: boolean) => void;
  onInsert: (markdown: string) => void;
}) {
  const [assets, setAssets] = useState<DocumentAsset[]>();
  const [loadedToken, setLoadedToken] = useState<string>();
  const [alternatives, setAlternatives] = useState<Record<string, string>>({});
  const [file, setFile] = useState<File>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!documentId || sessionExpired) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/api/workspace/documents/${documentId}/assets`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) {
          if (response.status === 401 || response.status === 403) onSessionExpired(true);
          throw new Error("Could not load images. Your Markdown is unchanged.");
        }
        const data = (await response.json()) as DocumentAsset[];
        if (!controller.signal.aborted) {
          setAssets(data);
          setLoadedToken(session.csrfToken);
          setError(undefined);
        }
      } catch {
        if (!controller.signal.aborted)
          setError(
            "Could not load images. Check your session or connection, then reload the list. Your Markdown is unchanged."
          );
      }
    }
    void load();
    return () => controller.abort();
  }, [documentId, session.csrfToken, sessionExpired, reload, onSessionExpired]);

  async function failure(response: Response) {
    if (response.status === 401 || response.status === 403) {
      onSessionExpired(true);
      setError(
        "Your session needs to be restored before managing images. Your Markdown remains here."
      );
      return;
    }
    const data = (await response.json().catch(() => ({}))) as { code?: string };
    setError(
      errors[data.code ?? ""] ??
        "Image operation failed. Your Markdown is unchanged; retry after checking the connection."
    );
  }

  async function upload() {
    if (!file || !documentId || disabled || sessionExpired) return;
    if (!["image/png", "image/jpeg"].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setError(
        "Choose a PNG or JPEG file no larger than 5 MiB. The server also verifies image contents and dimensions."
      );
      return;
    }
    setPending(true);
    setError(undefined);
    setNotice(undefined);
    const body = new FormData();
    body.append("file", file);
    try {
      const response = await fetch(`/api/workspace/documents/${documentId}/assets`, {
        method: "POST",
        credentials: "same-origin",
        headers: { [session.csrfHeaderName]: session.csrfToken },
        body,
      });
      if (!response.ok) {
        await failure(response);
        return;
      }
      const asset = (await response.json()) as DocumentAsset;
      setAssets((current) => [...(current ?? []), asset]);
      setFile(undefined);
      setNotice(
        "Image uploaded privately. Add alternative text and insert it into the draft; uploading does not publish it."
      );
    } catch {
      setError(
        "Upload interrupted. Reload the list before retrying to avoid a duplicate. Your Markdown is unchanged."
      );
    } finally {
      setPending(false);
    }
  }

  async function remove(asset: DocumentAsset) {
    if (
      disabled ||
      sessionExpired ||
      !window.confirm(
        "Delete this image permanently? Remove any unsaved Markdown references yourself. Historical revisions may also lose this image."
      )
    )
      return;
    setPending(true);
    setError(undefined);
    setNotice(undefined);
    try {
      const response = await fetch(`/api/workspace/assets/${asset.id}`, {
        method: "DELETE",
        credentials: "same-origin",
        headers: { [session.csrfHeaderName]: session.csrfToken },
      });
      if (!response.ok) {
        await failure(response);
        return;
      }
      setAssets((current) => current?.filter((item) => item.id !== asset.id));
      setNotice("Image deleted. Your Markdown was not modified.");
    } catch {
      setError(
        "Delete status could not be confirmed. Reload the list before retrying. Your Markdown is unchanged."
      );
    } finally {
      setPending(false);
    }
  }

  const loading = !assets || loadedToken !== session.csrfToken;

  return (
    <section className={styles.assets} aria-label="Document images">
      <h2>Document images</h2>
      {!documentId ? (
        <p>Save this document first to attach images. Your unsaved Markdown stays here.</p>
      ) : (
        <>
          <p>
            PNG/JPEG, up to 5 MiB, 4096 pixels per side and 12 megapixels. Uploads stay private
            until referenced by a published version. Maximum 50 images per document.
          </p>
          <label>
            Choose image
            <input
              type="file"
              accept="image/png,image/jpeg"
              disabled={disabled || pending || sessionExpired || loading}
              onChange={(event) => {
                setFile(event.target.files?.[0]);
                setError(undefined);
              }}
            />
          </label>
          <div className={styles.actions}>
            <button
              type="button"
              disabled={!file || disabled || pending || sessionExpired || loading}
              onClick={() => void upload()}
            >
              {pending ? "Working…" : "Upload image"}
            </button>
            <button
              type="button"
              disabled={pending || sessionExpired}
              onClick={() => {
                setAssets(undefined);
                setReload((value) => value + 1);
              }}
            >
              Reload image list
            </button>
          </div>
          {error && <p role="alert">{error}</p>}
          {notice && <p role="status">{notice}</p>}
          {!assets && !error && <p role="status">Loading images…</p>}
          {assets?.length === 0 && <p>No images attached yet.</p>}
          <ul className={styles.list}>
            {assets?.map((asset, index) => (
              <li key={asset.id}>
                <Image
                  src={asset.previewUrl}
                  alt={`Attachment ${index + 1}`}
                  width={asset.width}
                  height={asset.height}
                  unoptimized
                  className={styles.thumbnail}
                />
                <p>
                  Image {index + 1}: {asset.width} × {asset.height},{" "}
                  {Math.ceil(asset.byteSize / 1024)} KiB
                </p>
                <label>
                  Alternative text for image {index + 1}
                  <input
                    value={alternatives[asset.id] ?? ""}
                    maxLength={500}
                    disabled={disabled || pending}
                    onChange={(event) =>
                      setAlternatives((current) => ({ ...current, [asset.id]: event.target.value }))
                    }
                  />
                </label>
                <p>
                  Describe what readers need to understand. An empty description marks a decorative
                  image. Edit existing image descriptions directly in Markdown.
                </p>
                <div className={styles.actions}>
                  <button
                    type="button"
                    disabled={disabled || pending}
                    onClick={() => onInsert(assetMarkdown(asset.id, alternatives[asset.id] ?? ""))}
                  >
                    Insert image {index + 1}
                  </button>
                  <button
                    type="button"
                    disabled={disabled || pending || sessionExpired}
                    onClick={() => void remove(asset)}
                  >
                    Delete image {index + 1}
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <p>
            Deletion is permanent. Saved draft and active published references prevent deletion;
            older history alone does not preserve the file.
          </p>
        </>
      )}
    </section>
  );
}
