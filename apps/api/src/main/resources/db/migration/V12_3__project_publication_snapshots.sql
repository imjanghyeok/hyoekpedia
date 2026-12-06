CREATE TABLE published_projects (
    project_id UUID PRIMARY KEY REFERENCES projects(id),
    slug VARCHAR(120) NOT NULL UNIQUE,
    name VARCHAR(200) NOT NULL,
    summary VARCHAR(2000) NOT NULL,
    role_description VARCHAR(2000) NOT NULL,
    period_start DATE,
    period_end DATE,
    repository_url VARCHAR(2048),
    published_revision_number INTEGER NOT NULL CHECK (published_revision_number > 0),
    published_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    active BOOLEAN NOT NULL DEFAULT FALSE,
    owner_attests_public BOOLEAN NOT NULL DEFAULT FALSE,
    reviewed_by VARCHAR(32) NOT NULL
);
CREATE TABLE published_project_sources (
    project_id UUID NOT NULL REFERENCES published_projects(project_id),
    source_id UUID NOT NULL REFERENCES sources(id),
    position INTEGER NOT NULL CHECK (position >= 0 AND position < 20),
    reference_revision INTEGER NOT NULL CHECK (reference_revision > 0),
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (project_id, source_id),
    UNIQUE (project_id, position)
);
CREATE TABLE published_project_claims (
    claim_id UUID PRIMARY KEY REFERENCES project_claims(id),
    project_id UUID NOT NULL REFERENCES published_projects(project_id),
    position INTEGER NOT NULL CHECK (position >= 0 AND position < 50),
    statement VARCHAR(2000) NOT NULL,
    verification_status VARCHAR(32) NOT NULL
        CHECK (verification_status IN ('DRAFT','SUPPORTED','PARTIALLY_SUPPORTED','DISPUTED')),
    claim_revision INTEGER NOT NULL CHECK (claim_revision > 0),
    evidence_complete BOOLEAN NOT NULL,
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    UNIQUE (project_id, position)
);
CREATE TABLE published_project_evidence (
    -- Intentionally not a FK: unlinking working evidence must retain this reviewed historical snapshot.
    evidence_id UUID PRIMARY KEY,
    claim_id UUID NOT NULL REFERENCES published_project_claims(claim_id),
    evidence_type VARCHAR(20) NOT NULL CHECK (evidence_type IN ('SOURCE','KNOWLEDGE')),
    source_id UUID REFERENCES sources(id),
    document_id UUID REFERENCES documents(id),
    measurement_classification VARCHAR(20) NOT NULL
        CHECK (measurement_classification IN ('MEASURED','ESTIMATED','QUALITATIVE','INFERRED')),
    measurement_conditions VARCHAR(2000) NOT NULL,
    limitations VARCHAR(2000) NOT NULL,
    note VARCHAR(2000) NOT NULL,
    reference_revision INTEGER NOT NULL CHECK (reference_revision > 0),
    verified_reference_revision INTEGER CHECK (verified_reference_revision IS NULL OR verified_reference_revision > 0),
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    CHECK ((evidence_type='SOURCE' AND source_id IS NOT NULL AND document_id IS NULL)
        OR (evidence_type='KNOWLEDGE' AND document_id IS NOT NULL AND source_id IS NULL))
);
CREATE INDEX idx_published_project_evidence_claim ON published_project_evidence(claim_id,evidence_id);
