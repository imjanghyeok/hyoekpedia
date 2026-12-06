CREATE TABLE project_claims (
    id UUID PRIMARY KEY,
    project_id UUID NOT NULL REFERENCES projects(id),
    statement VARCHAR(2000) NOT NULL CHECK (length(trim(statement)) > 0),
    verification_status VARCHAR(32) NOT NULL DEFAULT 'DRAFT'
        CHECK (verification_status IN ('DRAFT', 'SUPPORTED', 'PARTIALLY_SUPPORTED', 'DISPUTED', 'RETIRED')),
    public_safe BOOLEAN NOT NULL DEFAULT FALSE,
    revision INTEGER NOT NULL CHECK (revision > 0),
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX idx_project_claims_project ON project_claims(project_id, created_at, id);

CREATE TABLE project_evidence (
    id UUID PRIMARY KEY,
    claim_id UUID NOT NULL REFERENCES project_claims(id),
    evidence_type VARCHAR(20) NOT NULL CHECK (evidence_type IN ('SOURCE', 'KNOWLEDGE')),
    source_id UUID REFERENCES sources(id),
    document_id UUID REFERENCES documents(id),
    measurement_classification VARCHAR(20) NOT NULL
        CHECK (measurement_classification IN ('MEASURED', 'ESTIMATED', 'QUALITATIVE', 'INFERRED')),
    measurement_conditions VARCHAR(2000) NOT NULL,
    limitations VARCHAR(2000) NOT NULL,
    note VARCHAR(2000) NOT NULL,
    public_safe BOOLEAN NOT NULL DEFAULT FALSE,
    verified_reference_revision INTEGER,
    CHECK ((evidence_type = 'SOURCE' AND source_id IS NOT NULL AND document_id IS NULL)
        OR (evidence_type = 'KNOWLEDGE' AND document_id IS NOT NULL AND source_id IS NULL)),
    CHECK (verified_reference_revision IS NULL OR verified_reference_revision > 0)
);
-- Full claim lookup serves owner detail, pin invalidation and ordered evidence reads.
CREATE INDEX idx_project_evidence_claim ON project_evidence(claim_id, id);
-- Partial unique indexes prevent duplicate links without conflating the two reference kinds.
CREATE UNIQUE INDEX uq_project_evidence_source ON project_evidence(claim_id, source_id) WHERE source_id IS NOT NULL;
CREATE UNIQUE INDEX uq_project_evidence_document ON project_evidence(claim_id, document_id) WHERE document_id IS NOT NULL;
