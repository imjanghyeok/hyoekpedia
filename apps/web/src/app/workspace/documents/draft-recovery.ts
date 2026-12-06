import type { ArticleSection } from "../../public-types";
import type { OwnerSession } from "../session-state";
import type { DocumentLifecycle, DocumentType, KnowledgeMaturity } from "./document-types";

export type DraftValues = {
  type: DocumentType;
  title: string;
  summary: string;
  contentMarkdown: string;
  lifecycle: DocumentLifecycle;
  knowledgeMaturity: KnowledgeMaturity | "";
  changeReason: string;
  articleSection?: ArticleSection;
};
export type RecoveryCopy = { version: 1; revision: number | null; values: DraftValues };
export const RECOVERY_PREFIX = "knowledge-os:private-draft:";
export const RECOVERY_LOGOUT = "knowledge-os:logout";
export const RECOVERY_CHANNEL = "knowledge-os-private-session";

export function ownerRecoveryPrefix(owner: Pick<OwnerSession, "provider" | "providerId">) {
  return `${RECOVERY_PREFIX}${encodeURIComponent(owner.provider)}:${encodeURIComponent(owner.providerId)}:`;
}
export function recoveryKey(owner: OwnerSession, documentId?: string) {
  return `${ownerRecoveryPrefix(owner)}${documentId ? encodeURIComponent(documentId) : "new"}`;
}
export function clearRecovery(storage: Storage, keepOwnerPrefix?: string) {
  for (let index = storage.length - 1; index >= 0; index -= 1) {
    const key = storage.key(index);
    if (key?.startsWith(RECOVERY_PREFIX) && (!keepOwnerPrefix || !key.startsWith(keepOwnerPrefix)))
      storage.removeItem(key);
  }
}
export function readRecovery(storage: Storage, key: string): RecoveryCopy | undefined {
  const raw = storage.getItem(key);
  if (!raw) return;
  try {
    const copy = JSON.parse(raw) as RecoveryCopy;
    const v = copy.values;
    if (
      copy.version !== 1 ||
      !(copy.revision === null || Number.isInteger(copy.revision)) ||
      !v ||
      (v.articleSection !== undefined && !["JOURNAL", "DICTIONARY"].includes(v.articleSection)) ||
      !["NOTE", "KNOWLEDGE"].includes(v.type) ||
      !["INBOX", "DRAFT", "REVIEW", "PUBLISHED"].includes(v.lifecycle) ||
      !["", "SEED", "GROWING", "VERIFIED", "APPLIED"].includes(v.knowledgeMaturity) ||
      typeof v.title !== "string" ||
      v.title.length > 200 ||
      typeof v.summary !== "string" ||
      v.summary.length > 1000 ||
      typeof v.contentMarkdown !== "string" ||
      v.contentMarkdown.length > 200000 ||
      typeof v.changeReason !== "string" ||
      v.changeReason.length > 500
    )
      throw new Error("Invalid recovery copy");
    return copy;
  } catch {
    storage.removeItem(key);
  }
}

/** No document text or credentials are sent between tabs. */
export function clearRecoveryOnLogout() {
  try {
    clearRecovery(window.sessionStorage);
  } catch {
    /* Storage may be unavailable. */
  }
  window.dispatchEvent(new Event(RECOVERY_LOGOUT));
  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel(RECOVERY_CHANNEL);
    channel.postMessage("logout");
    channel.close();
  }
}
