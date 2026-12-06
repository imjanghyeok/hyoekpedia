CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Match the lower(title) expression used by public search.
CREATE INDEX idx_published_snapshots_public_title_trgm
    ON published_document_snapshots
    USING gin (lower(title) gin_trgm_ops)
    WHERE visibility = 'PUBLIC';

-- Search only the explicitly published body.
CREATE INDEX idx_published_snapshots_public_body_trgm
    ON published_document_snapshots
    USING gin (lower(content_markdown) gin_trgm_ops)
    WHERE visibility = 'PUBLIC';
