CREATE TABLE document_connection_jobs (
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    scope VARCHAR(12) NOT NULL CHECK (scope IN ('WORKING','PUBLISHED')),
    owner_provider_id VARCHAR(100) NOT NULL,
    input_revision INTEGER NOT NULL,
    analyzer_version INTEGER NOT NULL DEFAULT 1,
    generation BIGINT NOT NULL DEFAULT 1,
    status VARCHAR(12) NOT NULL CHECK (status IN ('QUEUED','RUNNING','SUCCEEDED','FAILED','SUPERSEDED')),
    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 3),
    claim_token UUID,
    lease_until TIMESTAMPTZ,
    available_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    error_code VARCHAR(64),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (document_id,scope)
);
-- The scheduler only visits queued/retryable/expired work; one row coalesces each source/scope.
CREATE INDEX idx_connection_jobs_ready ON document_connection_jobs(available_at,updated_at)
    WHERE status IN ('QUEUED','RUNNING','FAILED');
CREATE TABLE automatic_document_connections (
    source_document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    scope VARCHAR(12) NOT NULL CHECK (scope IN ('WORKING','PUBLISHED')),
    target_document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    reason VARCHAR(12) NOT NULL CHECK (reason IN ('LINK','TAG')),
    weight INTEGER NOT NULL CHECK (weight > 0),
    input_revision INTEGER NOT NULL,
    PRIMARY KEY(source_document_id,scope,target_document_id),
    CHECK (source_document_id<>target_document_id)
);
CREATE INDEX idx_auto_connections_target ON automatic_document_connections(target_document_id);
CREATE TABLE document_connection_suppressions (
    source_document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    scope VARCHAR(12) NOT NULL CHECK (scope IN ('WORKING','PUBLISHED')),
    target_document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    PRIMARY KEY(source_document_id,scope,target_document_id),
    CHECK (source_document_id<>target_document_id)
);
CREATE VIEW effective_document_connections AS
WITH manual AS (
    SELECT source_document_id,target_document_id,'WORKING'::varchar AS scope,position FROM document_relations
    UNION ALL
    SELECT source_document_id,target_document_id,'PUBLISHED'::varchar,position FROM published_document_relations
), candidates AS (
    SELECT source_document_id,target_document_id,scope,0 AS priority,position AS ordering,'' AS slug FROM manual
    UNION ALL
    SELECT a.source_document_id,a.target_document_id,a.scope,
           CASE WHEN a.reason='LINK' THEN 1 ELSE 2 END,-a.weight,d.slug
    FROM automatic_document_connections a JOIN documents d ON d.id=a.target_document_id
    WHERE NOT EXISTS(SELECT 1 FROM manual m WHERE m.source_document_id=a.source_document_id AND m.scope=a.scope AND m.target_document_id=a.target_document_id)
      AND NOT EXISTS(SELECT 1 FROM document_connection_suppressions s WHERE s.source_document_id=a.source_document_id AND s.scope=a.scope AND s.target_document_id=a.target_document_id)
), ranked AS (
    SELECT source_document_id,target_document_id,scope,
           row_number() OVER(PARTITION BY source_document_id,scope ORDER BY priority,ordering,slug,target_document_id)-1 AS position
    FROM candidates
)
SELECT * FROM ranked WHERE position<6;
CREATE VIEW effective_working_document_relations AS
    SELECT source_document_id,target_document_id,position FROM effective_document_connections WHERE scope='WORKING';
CREATE VIEW effective_published_document_relations AS
    SELECT source_document_id,target_document_id,position FROM effective_document_connections WHERE scope='PUBLISHED';
