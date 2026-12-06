-- Existing deployments require an explicit migration plan for divergent public copies.
-- Fail before changing readers rather than revealing any previously unpublished edits.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM documents d
        LEFT JOIN published_document_snapshots s ON s.document_id = d.id
        WHERE d.document_type = 'KNOWLEDGE'
          AND d.lifecycle_status = 'PUBLISHED'
          AND d.visibility = 'PUBLIC'
          AND (
              d.published_revision_number IS DISTINCT FROM d.current_revision_number
              OR ROW(d.title, d.slug, d.summary, d.content_markdown, d.visibility,
                     d.knowledge_maturity, d.published_revision_number, d.published_at, d.article_section)
                 IS DISTINCT FROM
                 ROW(s.title, s.slug, s.summary, s.content_markdown, s.visibility,
                     s.knowledge_maturity, s.published_revision_number, s.published_at, s.article_section)
          )
    ) THEN
        RAISE EXCEPTION 'Existing public articles require reconciliation before switching to current article reads';
    END IF;
END $$;

DROP VIEW public_articles;
CREATE VIEW public_articles AS
SELECT id AS document_id, title, slug, summary, content_markdown, visibility, knowledge_maturity,
       published_revision_number, published_at, updated_at, article_section
FROM documents
WHERE document_type = 'KNOWLEDGE'
  AND lifecycle_status = 'PUBLISHED'
  AND visibility = 'PUBLIC';

ALTER TABLE published_document_tags
    DROP CONSTRAINT published_document_tags_document_id_fkey,
    ADD FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE;
ALTER TABLE published_document_assets
    DROP CONSTRAINT published_document_assets_document_id_fkey,
    ADD FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE;
ALTER TABLE published_document_relations
    DROP CONSTRAINT published_document_relations_source_document_id_fkey,
    ADD FOREIGN KEY (source_document_id) REFERENCES documents(id) ON DELETE CASCADE;

CREATE INDEX idx_documents_public_order ON documents (published_at DESC, id DESC)
    WHERE document_type = 'KNOWLEDGE' AND lifecycle_status = 'PUBLISHED'
      AND visibility = 'PUBLIC';
CREATE INDEX idx_documents_public_title_trgm ON documents USING gin (lower(title) gin_trgm_ops)
    WHERE document_type = 'KNOWLEDGE' AND lifecycle_status = 'PUBLISHED'
      AND visibility = 'PUBLIC';
CREATE INDEX idx_documents_public_body_trgm ON documents USING gin (lower(content_markdown) gin_trgm_ops)
    WHERE document_type = 'KNOWLEDGE' AND lifecycle_status = 'PUBLISHED'
      AND visibility = 'PUBLIC';
