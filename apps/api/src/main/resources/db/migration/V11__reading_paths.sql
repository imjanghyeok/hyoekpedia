CREATE TABLE reading_paths (
 id UUID PRIMARY KEY, owner_id VARCHAR(32) NOT NULL,
 title VARCHAR(200) NOT NULL CHECK (length(trim(title)) > 0), introduction VARCHAR(2000) NOT NULL,
 audience VARCHAR(1000) NOT NULL, slug VARCHAR(120) UNIQUE,
 revision INTEGER NOT NULL CHECK (revision > 0), published_revision INTEGER,
 published BOOLEAN NOT NULL DEFAULT FALSE, archived BOOLEAN NOT NULL DEFAULT FALSE,
 created_at TIMESTAMPTZ NOT NULL, updated_at TIMESTAMPTZ NOT NULL, published_at TIMESTAMPTZ,
 CHECK (NOT (published AND archived)), CHECK (slug IS NULL OR slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
CREATE INDEX idx_reading_paths_owner ON reading_paths(owner_id, updated_at DESC, id);
CREATE TABLE reading_path_steps (
 path_id UUID NOT NULL REFERENCES reading_paths(id), document_id UUID NOT NULL REFERENCES documents(id),
 position INTEGER NOT NULL CHECK (position BETWEEN 0 AND 49), PRIMARY KEY(path_id,position), UNIQUE(path_id,document_id)
);
CREATE TABLE published_reading_paths (
 path_id UUID PRIMARY KEY REFERENCES reading_paths(id), slug VARCHAR(120) NOT NULL UNIQUE,
 title VARCHAR(200) NOT NULL, introduction VARCHAR(2000) NOT NULL, audience VARCHAR(1000) NOT NULL,
 published_at TIMESTAMPTZ NOT NULL, updated_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE published_reading_path_steps (
 path_id UUID NOT NULL REFERENCES published_reading_paths(path_id),
 document_id UUID NOT NULL REFERENCES documents(id), position INTEGER NOT NULL CHECK(position BETWEEN 0 AND 49),
 PRIMARY KEY(path_id,position), UNIQUE(path_id,document_id)
);
CREATE INDEX idx_published_reading_path_document ON published_reading_path_steps(document_id);
ALTER TABLE audit_events DROP CONSTRAINT ck_audit_events_target_type,
 ADD CONSTRAINT ck_audit_events_target_type CHECK(target_type IN ('DOCUMENT','VISUAL_EXPLANATION_PROJECT','SOURCE','READING_PATH'));
