/** Public provider coordinates; read only from owner-controlled server environment. */
export type GiscusConfiguration = {
  repo: string;
  repoId: string;
  category: string;
  categoryId: string;
};

export function giscusConfiguration(
  environment: Record<string, string | undefined>
): GiscusConfiguration | undefined {
  const repo = environment.GISCUS_REPO?.trim();
  const repoId = environment.GISCUS_REPO_ID?.trim();
  const category = environment.GISCUS_CATEGORY?.trim();
  const categoryId = environment.GISCUS_CATEGORY_ID?.trim();
  if (!repo || !repoId || !category || !categoryId) return undefined;
  if (!/^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_.-]{1,100}$/.test(repo)) return undefined;
  if (![repoId, categoryId].every((value) => /^[A-Za-z0-9_+/=-]{1,200}$/.test(value)))
    return undefined;
  if (category.length > 100 || /\p{Cc}/u.test(category)) return undefined;
  return { repo, repoId, category, categoryId };
}

export function eligibleCommentTerm(document: {
  indexable?: boolean;
  commentTerm?: string | null;
}): string | undefined {
  return document.indexable &&
    typeof document.commentTerm === "string" &&
    /^knowledge-[a-f0-9]{64}$/.test(document.commentTerm)
    ? document.commentTerm
    : undefined;
}

export type CommentOrigins = { site: string; embed: string };

/** Cookies ignore ports: comment and owner hosts must differ, even on loopback. */
export function commentOrigins(
  environment: Record<string, string | undefined>
): CommentOrigins | undefined {
  try {
    const site = new URL(environment.APP_BASE_URL ?? "");
    const embed = new URL(environment.GISCUS_EMBED_ORIGIN ?? "");
    const loopback = (url: URL) => ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    for (const url of [site, embed]) {
      if (url.username || url.password || url.pathname !== "/" || url.search || url.hash)
        return undefined;
      if (url.protocol !== "https:" && !(url.protocol === "http:" && loopback(url)))
        return undefined;
    }
    if (site.hostname === embed.hostname) return undefined;
    return { site: site.origin, embed: embed.origin };
  } catch {
    return undefined;
  }
}

export function commentPathSlug(path: string): string | undefined {
  return /^\/comments\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(path)?.[1];
}
