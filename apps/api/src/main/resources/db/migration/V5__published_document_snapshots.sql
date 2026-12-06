-- published_at now means first known publication, retained after unpublish.
ALTER TABLE documents DROP CONSTRAINT ck_documents_published_timestamp;
ALTER TABLE documents
    ADD COLUMN published_revision_number INTEGER,
    ADD COLUMN reviewed_revision_number INTEGER,
    ADD CONSTRAINT ck_documents_published_timestamp CHECK (
        lifecycle_status <> 'PUBLISHED' OR published_at IS NOT NULL),
    ADD CONSTRAINT ck_documents_published_revision CHECK (
        published_revision_number IS NULL OR published_revision_number BETWEEN 1 AND current_revision_number),
    ADD CONSTRAINT ck_documents_reviewed_revision CHECK (
        reviewed_revision_number IS NULL OR reviewed_revision_number = current_revision_number);

-- Historical revisions are persisted evidence; no timestamp is invented when it is absent.
UPDATE documents d SET published_at = historical.first_published_at
FROM (SELECT document_id, MIN(created_at) AS first_published_at
      FROM document_revisions WHERE lifecycle_snapshot = 'PUBLISHED' GROUP BY document_id) historical
WHERE d.id = historical.document_id
  AND (d.published_at IS NULL OR historical.first_published_at < d.published_at);

UPDATE documents SET published_revision_number = current_revision_number WHERE lifecycle_status = 'PUBLISHED';
UPDATE documents SET reviewed_revision_number = current_revision_number WHERE lifecycle_status = 'REVIEW';

CREATE TABLE published_document_snapshots (
    document_id UUID PRIMARY KEY REFERENCES documents(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    slug VARCHAR(120) NOT NULL UNIQUE,
    summary VARCHAR(1000),
    content_markdown TEXT NOT NULL CHECK (char_length(content_markdown) <= 200000),
    visibility VARCHAR(20) NOT NULL CHECK (visibility IN ('PUBLIC', 'UNLISTED')),
    knowledge_maturity VARCHAR(20) NOT NULL CHECK (knowledge_maturity IN ('SEED', 'GROWING', 'VERIFIED', 'APPLIED')),
    published_revision_number INTEGER NOT NULL CHECK (published_revision_number >= 1),
    published_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);

-- Only already public/unlisted published Knowledge is migrated into a public projection.
INSERT INTO published_document_snapshots
    (document_id, title, slug, summary, content_markdown, visibility, knowledge_maturity,
     published_revision_number, published_at, updated_at)
SELECT id, title, slug, summary, content_markdown, visibility, knowledge_maturity,
       current_revision_number, published_at, updated_at
FROM documents WHERE document_type = 'KNOWLEDGE' AND lifecycle_status = 'PUBLISHED'
  AND visibility IN ('PUBLIC', 'UNLISTED');

-- Public list/search retain publication ordering independently of private edit timestamps.
CREATE INDEX idx_published_snapshots_public_order
    ON published_document_snapshots (published_at DESC, document_id DESC) WHERE visibility = 'PUBLIC';
