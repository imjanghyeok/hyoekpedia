CREATE TABLE source_approvals (
    id UUID PRIMARY KEY,
    source_id UUID NOT NULL REFERENCES sources(id),
    source_revision_number INTEGER NOT NULL CHECK (source_revision_number > 0),
    source_type VARCHAR(24) NOT NULL CHECK (source_type IN ('TISTORY','GITHUB_PR','GITHUB_ISSUE','GITHUB_COMMIT')),
    title VARCHAR(200) NOT NULL,
    canonical_url VARCHAR(2048) NOT NULL,
    published_at TIMESTAMPTZ,
    permitted_excerpt VARCHAR(1000),
    collection VARCHAR(80),
    approved_by VARCHAR(32) NOT NULL,
    approved_at TIMESTAMPTZ NOT NULL,
    owner_attests_public BOOLEAN NOT NULL CHECK (owner_attests_public),
    UNIQUE(source_id,source_revision_number),
    CHECK (source_type <> 'TISTORY' OR published_at IS NOT NULL),
    CHECK (collection IS NULL OR collection ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
ALTER TABLE sources ADD COLUMN active_approval_id UUID REFERENCES source_approvals(id);
CREATE INDEX idx_source_approvals_source ON source_approvals(source_id);
