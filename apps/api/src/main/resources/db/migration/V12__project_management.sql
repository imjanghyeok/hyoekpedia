CREATE TABLE projects (
 id UUID PRIMARY KEY, owner_id VARCHAR(32) NOT NULL,
 name VARCHAR(200) NOT NULL CHECK(length(trim(name))>0),
 slug VARCHAR(120) NOT NULL UNIQUE CHECK(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
 summary VARCHAR(2000) NOT NULL, role_description VARCHAR(2000) NOT NULL,
 period_start DATE, period_end DATE, repository_url VARCHAR(2048),
 visibility VARCHAR(20) NOT NULL DEFAULT 'PRIVATE' CHECK(visibility IN ('PRIVATE','PUBLIC')),
 archived BOOLEAN NOT NULL DEFAULT FALSE, current_revision_number INTEGER NOT NULL CHECK(current_revision_number>0),
 created_at TIMESTAMPTZ NOT NULL, updated_at TIMESTAMPTZ NOT NULL,
 CHECK(period_end IS NULL OR (period_start IS NOT NULL AND period_end>=period_start))
);
CREATE INDEX idx_projects_owner_updated ON projects(owner_id,updated_at DESC,id);
ALTER TABLE audit_events DROP CONSTRAINT ck_audit_events_target_type,
 ADD CONSTRAINT ck_audit_events_target_type CHECK(target_type IN ('DOCUMENT','VISUAL_EXPLANATION_PROJECT','SOURCE','READING_PATH','PROJECT'));
