CREATE TABLE documents (
    id UUID PRIMARY KEY,
    owner_provider_id VARCHAR(32) NOT NULL,
    document_type VARCHAR(20) NOT NULL,
    title VARCHAR(200) NOT NULL,
    slug VARCHAR(200),
    summary VARCHAR(1000),
    content_markdown TEXT NOT NULL,
    lifecycle_status VARCHAR(20) NOT NULL,
    visibility VARCHAR(20) NOT NULL DEFAULT 'PRIVATE',
    knowledge_maturity VARCHAR(20),
    current_revision_number INTEGER NOT NULL,
    entity_version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    published_at TIMESTAMPTZ,
    archived_at TIMESTAMPTZ,
    CONSTRAINT ck_documents_type CHECK (document_type IN ('NOTE', 'KNOWLEDGE')),
    CONSTRAINT ck_documents_lifecycle CHECK (
        lifecycle_status IN ('INBOX', 'DRAFT', 'REVIEW', 'PUBLISHED', 'ARCHIVED')
    ),
    CONSTRAINT ck_documents_visibility CHECK (visibility IN ('PRIVATE', 'UNLISTED', 'PUBLIC')),
    CONSTRAINT ck_documents_maturity CHECK (
        knowledge_maturity IS NULL OR knowledge_maturity IN ('SEED', 'GROWING', 'VERIFIED', 'APPLIED')
    ),
    CONSTRAINT ck_documents_type_maturity CHECK (
        (document_type = 'KNOWLEDGE' AND knowledge_maturity IS NOT NULL)
        OR (document_type = 'NOTE' AND knowledge_maturity IS NULL)
    ),
    CONSTRAINT ck_documents_title_length CHECK (char_length(title) <= 200),
    CONSTRAINT ck_documents_summary_length CHECK (summary IS NULL OR char_length(summary) <= 1000),
    CONSTRAINT ck_documents_body_length CHECK (char_length(content_markdown) <= 200000),
    CONSTRAINT ck_documents_revision_positive CHECK (current_revision_number >= 1),
    CONSTRAINT ck_documents_archive_timestamp CHECK (
        (lifecycle_status = 'ARCHIVED') = (archived_at IS NOT NULL)
    ),
    CONSTRAINT ck_documents_published_timestamp CHECK (
        (lifecycle_status = 'PUBLISHED') = (published_at IS NOT NULL)
    )
);

CREATE INDEX idx_documents_owner_lifecycle_updated
    ON documents (owner_provider_id, lifecycle_status, updated_at DESC, id DESC);

CREATE TABLE document_revisions (
    id UUID PRIMARY KEY,
    document_id UUID NOT NULL REFERENCES documents(id),
    revision_number INTEGER NOT NULL,
    title VARCHAR(200) NOT NULL,
    summary VARCHAR(1000),
    content_markdown TEXT NOT NULL,
    slug_snapshot VARCHAR(200),
    lifecycle_snapshot VARCHAR(20) NOT NULL,
    visibility_snapshot VARCHAR(20) NOT NULL,
    knowledge_maturity_snapshot VARCHAR(20),
    change_reason VARCHAR(500),
    created_by VARCHAR(32) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT uq_document_revisions_number UNIQUE (document_id, revision_number),
    CONSTRAINT ck_document_revisions_number_positive CHECK (revision_number >= 1),
    CONSTRAINT ck_document_revisions_lifecycle CHECK (
        lifecycle_snapshot IN ('INBOX', 'DRAFT', 'REVIEW', 'PUBLISHED', 'ARCHIVED')
    ),
    CONSTRAINT ck_document_revisions_visibility CHECK (
        visibility_snapshot IN ('PRIVATE', 'UNLISTED', 'PUBLIC')
    ),
    CONSTRAINT ck_document_revisions_maturity CHECK (
        knowledge_maturity_snapshot IS NULL
        OR knowledge_maturity_snapshot IN ('SEED', 'GROWING', 'VERIFIED', 'APPLIED')
    ),
    CONSTRAINT ck_document_revisions_body_length CHECK (char_length(content_markdown) <= 200000),
    CONSTRAINT ck_document_revisions_reason_length CHECK (
        change_reason IS NULL OR char_length(change_reason) <= 500
    )
);
