CREATE TABLE visual_explanation_projects (
    id UUID PRIMARY KEY,
    owner_provider_id VARCHAR(32) NOT NULL,
    schema_version INTEGER NOT NULL,
    project_json JSONB NOT NULL,
    lifecycle_status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    visibility VARCHAR(20) NOT NULL DEFAULT 'PRIVATE',
    current_revision_number INTEGER NOT NULL,
    entity_version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT ck_visual_projects_schema_version CHECK (schema_version = 1),
    CONSTRAINT ck_visual_projects_payload_object CHECK (jsonb_typeof(project_json) = 'object'),
    CONSTRAINT ck_visual_projects_payload_schema CHECK (
        project_json ? 'schemaVersion'
        AND project_json ->> 'schemaVersion' = schema_version::text
    ),
    CONSTRAINT ck_visual_projects_lifecycle CHECK (lifecycle_status = 'DRAFT'),
    CONSTRAINT ck_visual_projects_visibility CHECK (visibility = 'PRIVATE'),
    CONSTRAINT ck_visual_projects_revision_positive CHECK (current_revision_number >= 1)
);

CREATE INDEX idx_visual_projects_owner_updated
    ON visual_explanation_projects (owner_provider_id, updated_at DESC, id DESC);

CREATE TABLE visual_explanation_project_revisions (
    id UUID PRIMARY KEY,
    project_id UUID NOT NULL REFERENCES visual_explanation_projects(id),
    revision_number INTEGER NOT NULL,
    schema_version INTEGER NOT NULL,
    project_json JSONB NOT NULL,
    lifecycle_snapshot VARCHAR(20) NOT NULL,
    visibility_snapshot VARCHAR(20) NOT NULL,
    change_reason VARCHAR(500),
    created_by VARCHAR(32) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT uq_visual_project_revisions_number UNIQUE (project_id, revision_number),
    CONSTRAINT ck_visual_project_revisions_number_positive CHECK (revision_number >= 1),
    CONSTRAINT ck_visual_project_revisions_schema_version CHECK (schema_version = 1),
    CONSTRAINT ck_visual_project_revisions_payload_object CHECK (jsonb_typeof(project_json) = 'object'),
    CONSTRAINT ck_visual_project_revisions_payload_schema CHECK (
        project_json ? 'schemaVersion'
        AND project_json ->> 'schemaVersion' = schema_version::text
    ),
    CONSTRAINT ck_visual_project_revisions_lifecycle CHECK (lifecycle_snapshot = 'DRAFT'),
    CONSTRAINT ck_visual_project_revisions_visibility CHECK (visibility_snapshot = 'PRIVATE'),
    CONSTRAINT ck_visual_project_revisions_reason_length CHECK (
        change_reason IS NULL OR char_length(change_reason) <= 500
    )
);

ALTER TABLE audit_events
    DROP CONSTRAINT ck_audit_events_target_type,
    ADD CONSTRAINT ck_audit_events_target_type CHECK (
        target_type IN ('DOCUMENT', 'VISUAL_EXPLANATION_PROJECT')
    );
