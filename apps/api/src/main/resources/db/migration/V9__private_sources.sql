CREATE TABLE sources (
    id UUID PRIMARY KEY,
    owner_provider_id VARCHAR(32) NOT NULL,
    source_type VARCHAR(24) NOT NULL CHECK (source_type IN ('MANUAL','WEB_PAGE','TISTORY','GITHUB_PR','GITHUB_ISSUE','GITHUB_COMMIT','BOOK','AI_CONVERSATION','EXPERIMENT')),
    title VARCHAR(200) NOT NULL CHECK (length(trim(title)) > 0),
    canonical_url VARCHAR(2048),
    external_id VARCHAR(300),
    captured_at TIMESTAMPTZ NOT NULL,
    published_at TIMESTAMPTZ,
    content_classification VARCHAR(12) NOT NULL DEFAULT 'PRIVATE' CHECK (content_classification IN ('RESTRICTED','PRIVATE','UNLISTED','PUBLIC')),
    permitted_excerpt VARCHAR(1000),
    provider_category VARCHAR(200),
    availability VARCHAR(12) NOT NULL DEFAULT 'AVAILABLE' CHECK (availability IN ('AVAILABLE','UNAVAILABLE','REMOVED')),
    current_revision_number INTEGER NOT NULL CHECK (current_revision_number > 0),
    updated_at TIMESTAMPTZ NOT NULL,
    deleted_at TIMESTAMPTZ,
    CHECK (canonical_url IS NOT NULL OR external_id IS NOT NULL),
    UNIQUE (owner_provider_id, canonical_url),
    UNIQUE (owner_provider_id, source_type, external_id)
);
CREATE INDEX idx_sources_owner_captured ON sources(owner_provider_id,captured_at DESC,id DESC);
CREATE TABLE document_sources (
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    source_id UUID NOT NULL REFERENCES sources(id),
    position INTEGER NOT NULL CHECK (position >= 0 AND position < 20),
    PRIMARY KEY (document_id,source_id),
    UNIQUE(document_id,position)
);
CREATE INDEX idx_document_sources_source ON document_sources(source_id);
CREATE TABLE published_document_sources (
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    source_id UUID NOT NULL REFERENCES sources(id),
    position INTEGER NOT NULL CHECK (position >= 0 AND position < 20),
    PRIMARY KEY (document_id,source_id),
    UNIQUE(document_id,position)
);
CREATE INDEX idx_published_document_sources_source ON published_document_sources(source_id);
ALTER TABLE audit_events DROP CONSTRAINT ck_audit_events_target_type;
ALTER TABLE audit_events ADD CONSTRAINT ck_audit_events_target_type
    CHECK (target_type IN ('DOCUMENT','VISUAL_EXPLANATION_PROJECT','SOURCE'));
