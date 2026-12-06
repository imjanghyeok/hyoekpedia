import { createServer } from "node:http";
import { createHash } from "node:crypto";

const port = 18081;
const now = "2026-08-13T01:00:00Z";
let documents;
let nextId;
let visualProjects;
let visualBackendUnavailable;
let catalogueUnavailable;
let publicSnapshots;
let documentTags;
let snapshotTags;
let documentRelations;
let documentPrerequisites;
let snapshotPrerequisites;
let snapshotRelations;
let readingSeries;

const visualProjectId = "00000000-0000-0000-0000-000000000101";

function seed() {
  readingSeries = [];
  catalogueUnavailable = false;
  nextId = 8;
  visualProjects = [];
  visualBackendUnavailable = false;
  documents = [
    {
      id: "00000000-0000-0000-0000-000000000001",
      type: "KNOWLEDGE",
      title: "PRIVATE-SOURCE-MARKER",
      slug: "private-source-marker",
      summary: "Private draft summary",
      contentMarkdown: "## Private context\nNever public",
      lifecycle: "DRAFT",
      visibility: "PRIVATE",
      knowledgeMaturity: "SEED",
      currentRevisionNumber: 2,
      createdAt: now,
      updatedAt: now,
      publishedAt: null,
      archivedAt: null,
    },
    {
      id: "00000000-0000-0000-0000-000000000002",
      type: "KNOWLEDGE",
      title: "Direct-link knowledge",
      slug: "direct-link-knowledge",
      summary: "An unlisted but non-confidential document.",
      contentMarkdown: "## Direct access\nThis document is unlisted.",
      lifecycle: "PUBLISHED",
      visibility: "UNLISTED",
      knowledgeMaturity: "GROWING",
      currentRevisionNumber: 4,
      createdAt: now,
      updatedAt: now,
      publishedAt: now,
      archivedAt: null,
    },
    ...[
      [
        "Transaction boundaries",
        "transaction-boundaries",
        "How a use-case boundary keeps state consistent.",
        "VERIFIED",
      ],
      [
        "Reading database query plans",
        "reading-query-plans",
        "A practical guide to evidence before optimisation.",
        "GROWING",
      ],
      [
        "Distributed locks and their limits",
        "distributed-locks",
        "Failure modes matter more than a convenient API.",
        "APPLIED",
      ],
      [
        "The shape of an HTTP timeout",
        "http-timeouts",
        "Timeouts are a budget across a system, not one number.",
        "VERIFIED",
      ],
      [
        "Container images are not runtime memory",
        "container-runtime-memory",
        "Build artefacts and resident memory are separate concerns.",
        "SEED",
      ],
    ].map(([title, slug, summary, knowledgeMaturity], index) => ({
      id: `00000000-0000-0000-0000-${String(index + 3).padStart(12, "0")}`,
      type: "KNOWLEDGE",
      title,
      slug,
      summary,
      contentMarkdown: `## ${title}\nA public technical explanation.\n\n### References\n[Engineering reference](https://example.com)`,
      lifecycle: "PUBLISHED",
      visibility: "PUBLIC",
      knowledgeMaturity,
      currentRevisionNumber: 1,
      createdAt: now,
      updatedAt: now,
      publishedAt: now,
      archivedAt: null,
    })),
  ];
  publicSnapshots = new Map();
  documentTags = new Map();
  snapshotTags = new Map();
  documentRelations = new Map();
  documentPrerequisites = new Map();
  snapshotPrerequisites = new Map();
  snapshotRelations = new Map();
  for (const document of documents) {
    document.publicationReviewed = false;
    document.publishedRevisionNumber =
      document.lifecycle === "PUBLISHED" ? document.currentRevisionNumber : null;
    document.hasUnpublishedChanges = false;
    if (document.lifecycle === "PUBLISHED") publicSnapshots.set(document.id, { ...document });
  }
}

seed();

function json(response, status, body, cacheControl = "no-store") {
  response.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": cacheControl,
  });
  response.end(JSON.stringify(body));
}

function bodyOf(request) {
  return new Promise((resolve, reject) => {
    let raw = "";
    request.setEncoding("utf8");
    request.on("data", (chunk) => {
      raw += chunk;
    });
    request.on("end", () => {
      try {
        resolve(
          request.headers["content-type"]?.startsWith("application/x-www-form-urlencoded")
            ? Object.fromEntries(new URLSearchParams(raw))
            : raw
              ? JSON.parse(raw)
              : {}
        );
      } catch (error) {
        reject(error);
      }
    });
    request.on("error", reject);
  });
}

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function sessionValue(request) {
  return (request.headers.cookie ?? "")
    .split(";")
    .map((item) => item.trim())
    .find((item) => item.startsWith("KNOWLEDGE_OS_SESSION="))
    ?.slice("KNOWLEDGE_OS_SESSION=".length);
}

function actor(request) {
  const session = sessionValue(request);
  if (session === "e2e") return "fixture-owner";
  if (session === "e2e-other") return "fixture-other";
  return undefined;
}

function authorized(request) {
  return actor(request) === "fixture-owner";
}

function summary(document) {
  const {
    id,
    type,
    title,
    summary,
    lifecycle,
    visibility,
    knowledgeMaturity,
    currentRevisionNumber,
    updatedAt,
    archivedAt,
  } = document;
  return {
    id,
    type,
    title,
    summary,
    lifecycle,
    visibility,
    knowledgeMaturity,
    currentRevisionNumber,
    updatedAt,
    archivedAt,
  };
}

function page(items, url) {
  const pageNumber = Number(url.searchParams.get("page") ?? 0);
  const size = Number(url.searchParams.get("size") ?? 20);
  const start = pageNumber * size;
  return {
    items: items.slice(start, start + size),
    page: pageNumber,
    size,
    totalElements: items.length,
    totalPages: Math.ceil(items.length / size),
  };
}

function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function inlineMarkdown(value) {
  return escapeHtml(value).replace(
    /\[([^\]]+)]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" rel="nofollow noopener noreferrer">$1</a>'
  );
}

function renderMarkdown(markdown) {
  return markdown
    .split(/\n+/)
    .filter(Boolean)
    .map((line) => {
      if (line.startsWith("## ")) return `<h2>${inlineMarkdown(line.slice(3))}</h2>`;
      if (line.startsWith("### ")) return `<h3>${inlineMarkdown(line.slice(4))}</h3>`;
      return `<p>${inlineMarkdown(line)}</p>`;
    })
    .join("\n");
}

function publicProjection(document, snapshot = true) {
  if (snapshot) document = publicSnapshots.get(document.id) ?? document;
  return {
    title: document.title,
    slug: document.slug,
    summary: document.summary,
    renderedHtml: document.syntheticReaderHtml ?? renderMarkdown(document.contentMarkdown),
    renderingPolicyVersion: "commonmark-core-v1",
    indexable: document.visibility === "PUBLIC",
    commentTerm:
      document.visibility === "PUBLIC"
        ? "knowledge-" +
          createHash("sha256")
            .update("knowledge-os:knowledge-comments:v1:" + document.id)
            .digest("hex")
        : null,
    knowledgeMaturity: document.knowledgeMaturity,
    publishedAt: document.publishedAt,
    updatedAt: document.updatedAt,
  };
}

function publicSummary(document) {
  const { renderedHtml, renderingPolicyVersion, indexable, commentTerm, ...result } =
    publicProjection(document);
  void renderedHtml;
  void renderingPolicyVersion;
  void indexable;
  void commentTerm;
  return result;
}

function findDocument(id) {
  return documents.find((document) => document.id === id);
}

function projectResponse(project) {
  return structuredClone(project);
}

function projectSummary(project) {
  const { scenes, ...summary } = project;
  void scenes;
  return summary;
}

function validVisualProject(input) {
  return (
    input?.schemaVersion === 1 &&
    Array.isArray(input.scenes) &&
    input.scenes.length > 0 &&
    input.scenes.every(
      (scene) =>
        scene?.id &&
        scene.width === 1080 &&
        scene.height === 1920 &&
        Number.isInteger(scene.durationMillis) &&
        scene.durationMillis > 0 &&
        Array.isArray(scene.elements) &&
        Array.isArray(scene.connections) &&
        Array.isArray(scene.animations)
    )
  );
}

function createVisualProject(input) {
  return {
    id: visualProjectId,
    schemaVersion: input.schemaVersion,
    lifecycle: "DRAFT",
    visibility: "PRIVATE",
    currentRevisionNumber: 1,
    createdAt: now,
    updatedAt: now,
    scenes: structuredClone(input.scenes),
  };
}

createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", `http://127.0.0.1:${port}`);

  if (request.method === "POST" && url.pathname === "/api/e2e/reset") {
    seed();
    return json(response, 204, undefined);
  }

  if (request.method === "POST" && url.pathname === "/api/e2e/reading-series") {
    const selected = documents.filter((d) =>
      ["catalogue-note-1", "catalogue-note-2", "catalogue-note-3"].includes(d.slug)
    );
    selected[0].title = "W".repeat(200);
    selected[2].title = "\uC5F0\uACB0".repeat(100);
    for (const document of selected) publicSnapshots.set(document.id, { ...document });
    const steps = selected.map((d, position) => ({
      position,
      title: d.title,
      slug: d.slug,
      summary: d.summary,
    }));
    readingSeries = [
      {
        slug: "synthetic-series",
        title: "Synthetic reading series",
        introduction: "Synthetic path",
        audience: "Test reader",
        steps,
        publishedAt: now,
        updatedAt: now,
      },
      {
        slug: "long-choice",
        title: "W".repeat(200),
        introduction: "Synthetic alternate",
        audience: "Test reader",
        steps,
        publishedAt: now,
        updatedAt: now,
      },
    ];
    return json(response, 204, undefined);
  }
  if (
    request.method === "GET" &&
    url.pathname === "/api/public/reading-paths" &&
    readingSeries.length
  ) {
    return json(response, 200, {
      items: readingSeries,
      page: 0,
      size: 20,
      totalElements: readingSeries.length,
      totalPages: 1,
    });
  }
  if (
    request.method === "GET" &&
    readingSeries.length &&
    /^\/api\/public\/documents\/catalogue-note-[1-3]\/reading-paths$/.test(url.pathname)
  ) {
    return json(response, 200, readingSeries);
  }

  if (request.method === "POST" && url.pathname === "/api/e2e/visual-projects/unavailable") {
    visualBackendUnavailable = true;
    return json(response, 204, undefined);
  }

  const forceStaleMatch = url.pathname.match(/^\/api\/e2e\/visual-projects\/([^/]+)\/force-stale$/);
  if (request.method === "POST" && forceStaleMatch) {
    const project = visualProjects.find((candidate) => candidate.id === forceStaleMatch[1]);
    if (!project || actor(request) !== "fixture-owner")
      return json(response, 404, { code: "PROJECT_NOT_FOUND", correlationId: "e2e" });
    project.currentRevisionNumber += 1;
    project.updatedAt = "2026-08-13T01:00:01Z";
    return json(response, 204, undefined);
  }

  if (request.method === "POST" && url.pathname === "/api/e2e/catalogue") {
    const {
      count = 5,
      unavailable = false,
      titlePrefix = "Catalogue note",
      tag,
      longReader = false,
    } = await bodyOf(request);
    catalogueUnavailable = unavailable;
    const template = documents.find((document) => document.visibility === "PUBLIC");
    documents = [
      ...documents.filter((document) => document.visibility !== "PUBLIC"),
      ...Array.from({ length: count }, (_, index) => ({
        ...template,
        id: `catalogue-${index + 1}`,
        title: `${titlePrefix} ${index + 1}`,
        slug: `catalogue-note-${index + 1}`,
      })),
    ];
    for (const document of documents) {
      if (document.visibility !== "PUBLIC") continue;
      if (longReader)
        document.syntheticReaderHtml =
          Array.from(
            { length: 40 },
            (_, index) =>
              `<h2 id="section-${index + 1}">Synthetic section ${index + 1}</h2><p>${"Synthetic reading text. ".repeat(110)}</p>`
          ).join("") +
          `<pre><code>${"const safe = 1; ".repeat(80)}</code></pre><table><tbody><tr>${"<td>Synthetic wide cell</td>".repeat(12)}</tr></tbody></table>`;
      publicSnapshots.set(document.id, { ...document });
      if (tag) snapshotTags.set(document.id, [{ displayName: tag, normalizedName: tag }]);
    }
    return json(response, 204, undefined);
  }

  if (request.method === "POST" && url.pathname === "/api/e2e/legacy-unpublished") {
    const document = documents.find((item) => item.slug === "transaction-boundaries");
    Object.assign(document, {
      lifecycle: "REVIEW",
      visibility: "PRIVATE",
      publicationReviewed: true,
      publishedRevisionNumber: null,
    });
    return json(response, 204, undefined);
  }

  if (request.method === "POST" && url.pathname === "/api/e2e/sky-relations") {
    const listed = documents.filter((d) => d.visibility === "PUBLIC");
    snapshotRelations.set(listed[0].id, [listed[1].id, documents[0].id, documents[1].id]);
    snapshotPrerequisites.set(listed[2].id, [listed[0].id]);
    return json(response, 204, undefined);
  }

  if (
    request.method === "GET" &&
    ["/api/public/knowledge-graph", "/api/public/knowledge-galaxies"].includes(url.pathname)
  ) {
    if (catalogueUnavailable) return json(response, 503, { code: "UNAVAILABLE" });
    const items = documents.filter(
      (d) =>
        d.type === "KNOWLEDGE" &&
        d.lifecycle === "PUBLISHED" &&
        d.visibility === "PUBLIC" &&
        publicSnapshots.has(d.id)
    );
    const selected =
      url.pathname === "/api/public/knowledge-galaxies"
        ? items.slice(0, 250)
        : items.slice(
            Number(url.searchParams.get("page") || 0) * 200,
            (Number(url.searchParams.get("page") || 0) + 1) * 200
          );
    const eligible = new Map(selected.map((d) => [d.id, d.slug]));
    const edges = selected.flatMap((d) => [
      ...(snapshotRelations.get(d.id) || [])
        .filter((id) => eligible.has(id))
        .map((id) => ({ source: d.slug, target: eligible.get(id), kind: "RELATED" })),
      ...(snapshotPrerequisites.get(d.id) || [])
        .filter((id) => eligible.has(id))
        .map((id) => ({ source: eligible.get(id), target: d.slug, kind: "PREREQUISITE" })),
    ]);
    // Keep the existing PUBLIC snapshot eligibility while serving the current sky contract.
    if (url.pathname === "/api/public/knowledge-galaxies") {
      const root = selected[0]?.slug;
      const overview = url.searchParams.get("overview") === "true";
      return json(
        response,
        200,
        {
          nodes: overview
            ? []
            : selected.map((d) => {
                const n = publicSummary(d);
                return { title: n.title, slug: n.slug, summary: n.summary };
              }),
          edges: overview ? [] : edges,
          galaxies: root
            ? [{ root, title: publicSummary(selected[0]).title, count: items.length }]
            : [],
          routes: [],
          crossings: [],
          selectedGalaxy: overview ? null : (root ?? null),
          totalElements: items.length,
          selectionMissing:
            !!url.searchParams.get("galaxy") && url.searchParams.get("galaxy") !== root,
        },
        "no-store"
      );
    }
    return json(
      response,
      200,
      {
        nodes: selected.map((d) => {
          const n = publicSummary(d);
          return { title: n.title, slug: n.slug, summary: n.summary };
        }),
        edges,
        page: Number(url.searchParams.get("page") || 0),
        size: 200,
        totalElements: items.length,
        totalPages: Math.ceil(items.length / 200),
      },
      "no-store"
    );
  }

  if (request.method === "GET" && url.pathname === "/api/public/documents") {
    if (catalogueUnavailable) return json(response, 503, { code: "UNAVAILABLE" });
    const query = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    if (query.length > 200 || query.includes("\0"))
      return json(response, 400, { code: "PUBLICATION_VALIDATION_FAILED" });
    const listed = documents
      .filter(
        (document) =>
          document.type === "KNOWLEDGE" &&
          document.lifecycle === "PUBLISHED" &&
          document.visibility === "PUBLIC"
      )
      .filter(
        (document) =>
          !url.searchParams.get("tag") ||
          (snapshotTags.get(document.id) ?? []).some(
            (tag) => tag.normalizedName === url.searchParams.get("tag").trim().toLowerCase()
          )
      )
      .map(publicSummary)
      .filter(
        (document) =>
          !query ||
          document.title.toLowerCase().includes(query) ||
          (document.summary ?? "").toLowerCase().includes(query)
      );
    return json(response, 200, page(listed, url), "public, no-cache, must-revalidate");
  }

  const publicPrerequisite = url.pathname.match(
    /^\/api\/public\/documents\/([^/]+)\/(prerequisites|backlinks)$/
  );
  if (request.method === "GET" && publicPrerequisite) {
    const source = documents.find(
      (item) =>
        item.slug === decodeURIComponent(publicPrerequisite[1]) &&
        item.lifecycle === "PUBLISHED" &&
        item.visibility === "PUBLIC"
    );
    if (!source) return json(response, 404, { code: "PUBLIC_DOCUMENT_NOT_FOUND" });
    const eligible = (item) =>
      item && item.lifecycle === "PUBLISHED" && item.visibility === "PUBLIC";
    if (publicPrerequisite[2] === "prerequisites")
      return json(
        response,
        200,
        (snapshotPrerequisites.get(source.id) ?? [])
          .map((id) => documents.find((item) => item.id === id))
          .filter(eligible)
          .map(publicSummary)
      );
    const reverse = (relations) =>
      documents
        .filter((item) => eligible(item) && (relations.get(item.id) ?? []).includes(source.id))
        .map(publicSummary);
    return json(response, 200, {
      relatedBy: reverse(snapshotRelations),
      requiredBy: reverse(snapshotPrerequisites),
    });
  }

  if (request.method === "GET" && url.pathname === "/api/public/visuals")
    return json(response, 200, { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
  if (request.method === "GET" && /^\/api\/public\/documents\/[^/]+\/visuals$/.test(url.pathname))
    return json(response, 200, []);

  const publicRelated = url.pathname.match(/^\/api\/public\/documents\/([^/]+)\/related$/);
  if (request.method === "GET" && publicRelated) {
    const source = documents.find(
      (item) =>
        item.slug === decodeURIComponent(publicRelated[1]) &&
        item.lifecycle === "PUBLISHED" &&
        item.visibility === "PUBLIC"
    );
    if (!source) return json(response, 404, { code: "PUBLIC_DOCUMENT_NOT_FOUND" });
    const targets = (snapshotRelations.get(source.id) ?? [])
      .map((id) => documents.find((item) => item.id === id))
      .filter((item) => item && item.lifecycle === "PUBLISHED" && item.visibility === "PUBLIC");
    return json(
      response,
      200,
      targets.map((item) => publicSummary(item))
    );
  }

  const publicTagsMatch = url.pathname.match(/^\/api\/public\/documents\/([^/]+)\/tags$/);
  if (request.method === "GET" && (url.pathname === "/api/public/tags" || publicTagsMatch)) {
    const eligible = documents.filter(
      (document) =>
        document.type === "KNOWLEDGE" &&
        document.lifecycle === "PUBLISHED" &&
        document.visibility === "PUBLIC"
    );
    if (publicTagsMatch) {
      const document = eligible.find(
        (item) => item.slug === decodeURIComponent(publicTagsMatch[1])
      );
      return document
        ? json(response, 200, snapshotTags.get(document.id) ?? [])
        : json(response, 404, { code: "PUBLIC_DOCUMENT_NOT_FOUND" });
    }
    const tags = new Map(
      eligible.flatMap((document) =>
        (snapshotTags.get(document.id) ?? []).map((tag) => [tag.normalizedName, tag])
      )
    );
    return json(response, 200, [...tags.values()]);
  }

  const publicMatch = url.pathname.match(/^\/api\/public\/documents\/([^/]+)$/);
  if (request.method === "GET" && publicMatch) {
    const slug = decodeURIComponent(publicMatch[1]);
    const document = documents.find(
      (candidate) =>
        candidate.slug === slug &&
        candidate.type === "KNOWLEDGE" &&
        candidate.lifecycle === "PUBLISHED" &&
        candidate.visibility === "PUBLIC"
    );
    return document
      ? json(response, 200, publicProjection(document), "public, no-cache, must-revalidate")
      : json(response, 404, { code: "PUBLIC_DOCUMENT_NOT_FOUND", correlationId: "e2e" });
  }

  if (request.method === "GET" && url.pathname === "/api/owner/login") {
    return json(response, 200, { csrfHeaderName: "X-CSRF-TOKEN", csrfToken: "fixture-login-csrf" });
  }
  if (request.method === "POST" && url.pathname === "/api/owner/session") {
    if (request.headers["x-csrf-token"] !== "fixture-login-csrf")
      return json(response, 403, { code: "CSRF_INVALID" });
    const input = await bodyOf(request);
    if (input.username !== "owner" || input.password !== "FixtureOwnerPassword!")
      return json(response, 401, { code: "OWNER_LOGIN_FAILED" });
    response.setHeader("Set-Cookie", "KNOWLEDGE_OS_SESSION=e2e; Path=/; HttpOnly; SameSite=Lax");
    return json(response, 204, undefined);
  }
  if (request.method === "POST" && url.pathname === "/api/workspace/session/logout") {
    if (!authorized(request)) return json(response, 401, { code: "AUTHENTICATION_REQUIRED" });
    response.setHeader(
      "Set-Cookie",
      "KNOWLEDGE_OS_SESSION=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0"
    );
    return json(response, 204, undefined);
  }

  if (url.pathname.startsWith("/api/workspace/") && !actor(request)) {
    return json(response, 401, { code: "AUTHENTICATION_REQUIRED", correlationId: "e2e" });
  }

  if (
    url.pathname.startsWith("/api/workspace/") &&
    !authorized(request) &&
    !url.pathname.startsWith("/api/workspace/visual-projects")
  ) {
    return json(response, 403, { code: "OWNER_ACCESS_REQUIRED", correlationId: "e2e" });
  }

  if (request.method === "GET" && url.pathname === "/api/workspace/visual-publications/candidates")
    return json(response, 200, { items: [], page: 0, size: 10, totalElements: 0, totalPages: 0 });
  const visualLinksMatch = url.pathname.match(/^\/api\/workspace\/documents\/([^/]+)\/visuals$/);
  if (request.method === "GET" && visualLinksMatch) {
    const document = documents.find((item) => item.id === visualLinksMatch[1]);
    return document
      ? json(response, 200, { document, visuals: [] })
      : json(response, 404, { code: "DOCUMENT_NOT_FOUND" });
  }
  if (
    request.method === "GET" &&
    /^\/api\/workspace\/visual-projects\/[^/]+\/publication$/.test(url.pathname)
  )
    return json(response, 200, {
      publicationRevisionNumber: 0,
      slug: null,
      visibility: null,
      currentSnapshot: null,
    });

  const prerequisiteMatch = url.pathname.match(
    /^\/api\/workspace\/documents\/([^/]+)\/(prerequisites)$/
  );
  if (prerequisiteMatch) {
    const document = documents.find((item) => item.id === prerequisiteMatch[1]);
    if (!document) return json(response, 404, { code: "DOCUMENT_NOT_FOUND" });
    const projection = (item) => ({
      id: item.id,
      title: item.title,
      slug: item.slug,
      lifecycle: item.lifecycle,
      visibility: item.visibility,
    });
    if (request.method !== "GET") return json(response, 405, { code: "METHOD_NOT_ALLOWED" });
    return json(response, 200, {
      document,
      prerequisites: (documentPrerequisites.get(document.id) ?? []).map((id) =>
        projection(documents.find((item) => item.id === id))
      ),
    });
  }

  const relationMatch = url.pathname.match(
    /^\/api\/workspace\/documents\/([^/]+)\/(related|related-candidates)$/
  );
  if (relationMatch) {
    const document = documents.find((item) => item.id === relationMatch[1]);
    if (!document) return json(response, 404, { code: "DOCUMENT_NOT_FOUND" });
    const projection = (item) => ({
      id: item.id,
      title: item.title,
      slug: item.slug,
      lifecycle: item.lifecycle,
      visibility: item.visibility,
    });
    if (relationMatch[2] === "related-candidates") {
      const query = (url.searchParams.get("q") ?? "").toLowerCase();
      const items = documents.filter(
        (item) =>
          item.id !== document.id &&
          item.type === "KNOWLEDGE" &&
          item.slug &&
          item.title.toLowerCase().includes(query)
      );
      const page = Number(url.searchParams.get("page") ?? 0),
        size = Number(url.searchParams.get("size") ?? 10);
      return json(response, 200, {
        items: items.slice(page * size, (page + 1) * size).map(projection),
        page,
        size,
        totalElements: items.length,
        totalPages: Math.ceil(items.length / size),
      });
    }
    if (request.method === "PUT") {
      const input = await bodyOf(request);
      if (input.expectedRevisionNumber !== document.currentRevisionNumber)
        return json(response, 409, { code: "STALE_DOCUMENT_REVISION" });
      if (
        JSON.stringify(input.targetDocumentIds) !==
        JSON.stringify(documentRelations.get(document.id) ?? [])
      ) {
        document.currentRevisionNumber += 1;
        document.publicationReviewed = false;
        if (document.lifecycle === "REVIEW") document.lifecycle = "DRAFT";
        documentRelations.set(document.id, input.targetDocumentIds);
      }
    }
    return json(response, 200, {
      document,
      relatedDocuments: (documentRelations.get(document.id) ?? []).map((id) =>
        projection(documents.find((item) => item.id === id))
      ),
    });
  }

  const tagsMatch = url.pathname.match(/^\/api\/workspace\/documents\/([^/]+)\/tags$/);
  if (tagsMatch) {
    const document = documents.find((item) => item.id === tagsMatch[1]);
    if (!document) return json(response, 404, { code: "DOCUMENT_NOT_FOUND" });
    if (request.method === "PUT") {
      const input = await bodyOf(request);
      if (input.expectedRevisionNumber !== document.currentRevisionNumber)
        return json(response, 409, { code: "STALE_DOCUMENT_REVISION" });
      const tags = [
        ...new Map(
          input.tags.map((name) => {
            const displayName = name.normalize("NFKC").trim().replace(/\s+/g, " ");
            return [
              displayName.toLowerCase(),
              { normalizedName: displayName.toLowerCase(), displayName },
            ];
          })
        ).values(),
      ];
      if (JSON.stringify(tags) !== JSON.stringify(documentTags.get(document.id) ?? [])) {
        document.currentRevisionNumber += 1;
        document.publicationReviewed = false;
        if (document.lifecycle === "REVIEW") document.lifecycle = "DRAFT";
        documentTags.set(document.id, tags);
      }
    }
    return json(response, 200, { document, tags: documentTags.get(document.id) ?? [] });
  }

  if (
    request.method === "GET" &&
    /^\/api\/workspace\/documents\/[^/]+\/assets$/.test(url.pathname)
  ) {
    return json(response, 200, []);
  }

  if (request.method === "POST" && url.pathname === "/api/workspace/markdown-preview") {
    const input = await bodyOf(request);
    return json(response, 200, {
      renderedHtml: renderMarkdown(input.contentMarkdown),
      renderingPolicyVersion: "fixture-markdown",
    });
  }

  if (request.method === "GET" && url.pathname === "/api/workspace/owner") {
    if (actor(request) !== "fixture-owner")
      return json(response, 403, { code: "OWNER_ACCESS_REQUIRED", correlationId: "e2e" });
    return json(response, 200, {
      provider: "local",
      providerId: "1",
      login: "fixture-owner",
      csrfHeaderName: "X-CSRF-TOKEN",
      csrfToken: "fixture-csrf",
    });
  }

  if (url.pathname.startsWith("/api/workspace/visual-projects") && visualBackendUnavailable) {
    return json(response, 503, {
      code: "VISUAL_PROJECT_BACKEND_UNAVAILABLE",
      correlationId: "e2e",
    });
  }

  if (url.pathname === "/api/workspace/visual-projects" && request.method === "GET") {
    if (actor(request) !== "fixture-owner")
      return json(response, 403, { code: "OWNER_ACCESS_REQUIRED", correlationId: "e2e" });
    return json(response, 200, page(visualProjects.map(projectSummary), url));
  }

  if (url.pathname === "/api/workspace/visual-projects" && request.method === "POST") {
    if (actor(request) !== "fixture-owner")
      return json(response, 403, { code: "OWNER_ACCESS_REQUIRED", correlationId: "e2e" });
    const input = await bodyOf(request);
    if (!validVisualProject(input))
      return json(response, 400, { code: "INVALID_STRUCTURE", correlationId: "e2e" });
    const project = createVisualProject(input);
    visualProjects = [project];
    return json(response, 201, projectResponse(project));
  }

  const visualProjectMatch = url.pathname.match(/^\/api\/workspace\/visual-projects\/([^/]+)$/);
  if (visualProjectMatch) {
    const project = visualProjects.find((candidate) => candidate.id === visualProjectMatch[1]);
    if (actor(request) !== "fixture-owner" || !project) {
      return json(response, 404, { code: "PROJECT_NOT_FOUND", correlationId: "e2e" });
    }
    if (request.method === "GET") return json(response, 200, projectResponse(project));
    if (request.method === "PUT") {
      const input = await bodyOf(request);
      if (!validVisualProject(input))
        return json(response, 400, { code: "INVALID_STRUCTURE", correlationId: "e2e" });
      if (input.expectedRevisionNumber !== project.currentRevisionNumber) {
        return json(response, 409, { code: "STALE_PROJECT_REVISION", correlationId: "e2e" });
      }
      project.schemaVersion = input.schemaVersion;
      project.scenes = structuredClone(input.scenes);
      project.currentRevisionNumber += 1;
      project.updatedAt = "2026-08-13T01:00:01Z";
      return json(response, 200, projectResponse(project));
    }
  }

  if (url.pathname === "/api/workspace/documents" && request.method === "GET") {
    const active = documents.filter((document) => document.lifecycle !== "ARCHIVED").map(summary);
    return json(response, 200, page(active, url));
  }

  if (url.pathname === "/api/workspace/documents" && request.method === "POST") {
    const input = await bodyOf(request);
    if (input.type != null && input.type !== "KNOWLEDGE")
      return json(response, 400, { code: "DOCUMENT_VALIDATION_FAILED" });
    await delay(350);
    const id = `00000000-0000-0000-0000-${String(nextId++).padStart(12, "0")}`;
    const document = {
      id,
      type: "KNOWLEDGE",
      title: input.title,
      slug: null,
      summary: input.summary,
      contentMarkdown: input.contentMarkdown,
      lifecycle: "DRAFT",
      visibility: "PRIVATE",
      knowledgeMaturity: "SEED",
      currentRevisionNumber: 1,
      createdAt: now,
      updatedAt: now,
      publishedAt: null,
      archivedAt: null,
      publicationReviewed: false,
      publishedRevisionNumber: null,
      hasUnpublishedChanges: false,
    };
    documents.push(document);
    return json(response, 201, document);
  }

  const revisionsMatch = url.pathname.match(/^\/api\/workspace\/documents\/([^/]+)\/revisions$/);
  if (request.method === "GET" && revisionsMatch) {
    const document = findDocument(revisionsMatch[1]);
    if (!document) return json(response, 404, { code: "DOCUMENT_NOT_FOUND" });
    return json(
      response,
      200,
      page(
        [
          {
            revisionNumber: document.currentRevisionNumber,
            title: document.title,
            lifecycle: document.lifecycle,
            visibility: document.visibility,
            knowledgeMaturity: document.knowledgeMaturity,
            changeReason: null,
            createdBy: "1",
            createdAt: document.updatedAt,
          },
        ],
        url
      )
    );
  }

  const commandMatch = url.pathname.match(
    /^\/api\/workspace\/documents\/([^/]+)\/(review|publication-preview|publish|unpublish)$/
  );
  if (request.method === "POST" && commandMatch) {
    const document = findDocument(commandMatch[1]);
    if (!document) return json(response, 404, { code: "DOCUMENT_NOT_FOUND" });
    const input = await bodyOf(request);
    const action = commandMatch[2];
    if (input.expectedRevisionNumber !== document.currentRevisionNumber) {
      return json(response, 409, { code: "STALE_DOCUMENT_REVISION", correlationId: "e2e" });
    }
    if (action === "review") {
      if (document.lifecycle !== "PUBLISHED") document.lifecycle = "REVIEW";
      document.currentRevisionNumber += 1;
      document.publicationReviewed = true;
      document.hasUnpublishedChanges =
        document.lifecycle === "PUBLISHED" && document.publishedRevisionNumber != null;
      return json(response, 200, document);
    }
    if (["publication-preview", "publish"].includes(action) && !document.publicationReviewed)
      return json(response, 409, { code: "PUBLICATION_STATE_INVALID" });
    if (
      ["publication-preview", "publish"].includes(action) &&
      document.publishedRevisionNumber != null &&
      document.slug !== input.slug
    )
      return json(response, 400, { code: "PUBLICATION_VALIDATION_FAILED" });
    if (["publication-preview", "publish"].includes(action) && input.visibility !== "PUBLIC")
      return json(response, 400, { code: "PUBLICATION_VALIDATION_FAILED" });
    if (action === "publication-preview") {
      return json(response, 200, {
        ...publicProjection({ ...document, slug: input.slug }, false),
        revisionNumber: document.currentRevisionNumber,
      });
    }
    if (action === "publish") {
      document.slug = input.slug;
      document.visibility = input.visibility;
      document.lifecycle = "PUBLISHED";
      document.publishedAt ??= now;
      document.updatedAt = new Date().toISOString();
      document.currentRevisionNumber += 1;
      document.publishedRevisionNumber = document.currentRevisionNumber;
      document.hasUnpublishedChanges = false;
      document.publicationReviewed = false;
      publicSnapshots.set(document.id, { ...document });
      snapshotPrerequisites.set(document.id, [...(documentPrerequisites.get(document.id) ?? [])]);
      snapshotRelations.set(document.id, [...(documentRelations.get(document.id) ?? [])]);
      snapshotTags.set(document.id, structuredClone(documentTags.get(document.id) ?? []));
      return json(response, 200, document);
    }
    document.visibility = "PRIVATE";
    document.lifecycle = "DRAFT";
    document.publicationReviewed = false;
    document.hasUnpublishedChanges = false;
    document.currentRevisionNumber += 1;
    return json(response, 200, document);
  }

  const detailMatch = url.pathname.match(/^\/api\/workspace\/documents\/([^/]+)$/);
  if (request.method === "PUT" && detailMatch) {
    const document = findDocument(detailMatch[1]);
    if (!document) return json(response, 404, { code: "DOCUMENT_NOT_FOUND" });
    const input = await bodyOf(request);
    if (input.expectedRevisionNumber !== document.currentRevisionNumber)
      return json(response, 409, { code: "STALE_DOCUMENT_REVISION" });
    if (document.lifecycle === "ARCHIVED")
      return json(response, 409, { code: "DOCUMENT_TRANSITION_INVALID" });
    const prerequisiteIds = input.links?.prerequisiteArticleIds;
    if (prerequisiteIds) {
      const reaches = (from, target, seen = new Set()) =>
        from === target ||
        (!seen.has(from) &&
          (seen.add(from),
          (documentPrerequisites.get(from) ?? []).some((id) => reaches(id, target, seen))));
      if (prerequisiteIds.some((id) => reaches(id, document.id)))
        return json(response, 409, { code: "DOCUMENT_RELATION_CYCLE" });
      documentPrerequisites.set(document.id, prerequisiteIds);
    }
    Object.assign(document, {
      title: input.title,
      summary: input.summary,
      contentMarkdown: input.contentMarkdown,
      lifecycle:
        document.lifecycle === "PUBLISHED"
          ? "PUBLISHED"
          : input.lifecycle === "REVIEW"
            ? "DRAFT"
            : input.lifecycle,
      currentRevisionNumber: document.currentRevisionNumber + 1,
      publicationReviewed: false,
      hasUnpublishedChanges:
        document.lifecycle === "PUBLISHED" && document.publishedRevisionNumber != null,
    });
    return json(response, 200, document);
  }

  if (request.method === "GET" && detailMatch) {
    const document = findDocument(detailMatch[1]);
    return document
      ? json(response, 200, document)
      : json(response, 404, { code: "DOCUMENT_NOT_FOUND" });
  }

  return json(response, 404, { code: "NOT_FOUND" });
}).listen(port, "127.0.0.1", () => {
  process.stdout.write(`fixture API listening on ${port}\n`);
});
