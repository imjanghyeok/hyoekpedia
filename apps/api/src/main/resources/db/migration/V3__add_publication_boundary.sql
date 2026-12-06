ALTER TABLE documents
    ADD CONSTRAINT ck_documents_slug_length CHECK (slug IS NULL OR char_length(slug) <= 120),
    ADD CONSTRAINT ck_documents_slug_format CHECK (
        slug IS NULL OR slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
    );

CREATE UNIQUE INDEX uq_documents_slug
    ON documents (slug)
    WHERE slug IS NOT NULL;

CREATE INDEX idx_documents_public_list
    ON documents (published_at DESC, id DESC)
    WHERE document_type = 'KNOWLEDGE'
      AND lifecycle_status = 'PUBLISHED'
      AND visibility = 'PUBLIC';

CREATE TABLE audit_events (
    id UUID PRIMARY KEY,
    event_type VARCHAR(64) NOT NULL,
    actor_type VARCHAR(20) NOT NULL,
    actor_id VARCHAR(32) NOT NULL,
    target_type VARCHAR(32) NOT NULL,
    target_id UUID NOT NULL,
    correlation_id VARCHAR(100) NOT NULL,
    metadata_json JSONB NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT ck_audit_events_actor_type CHECK (actor_type = 'OWNER'),
    CONSTRAINT ck_audit_events_target_type CHECK (target_type = 'DOCUMENT'),
    CONSTRAINT ck_audit_events_metadata_object CHECK (jsonb_typeof(metadata_json) = 'object')
);
