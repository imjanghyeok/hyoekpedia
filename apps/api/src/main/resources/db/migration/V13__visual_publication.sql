CREATE TABLE visual_publication_reviews (
    id UUID PRIMARY KEY,
    project_id UUID NOT NULL REFERENCES visual_explanation_projects(id),
    selected_revision_number INTEGER NOT NULL CHECK (selected_revision_number >= 1),
    project_revision_number INTEGER NOT NULL CHECK (project_revision_number >= 1),
    renderer_version VARCHAR(80) NOT NULL,
    safe_payload JSONB NOT NULL CHECK (jsonb_typeof(safe_payload)='object' AND octet_length(safe_payload::text)<=3000000),
    created_at TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ,
    FOREIGN KEY(project_id, selected_revision_number) REFERENCES visual_explanation_project_revisions(project_id, revision_number)
);
CREATE TABLE visual_publications (
    project_id UUID PRIMARY KEY REFERENCES visual_explanation_projects(id),
    slug VARCHAR(120) UNIQUE,
    visibility VARCHAR(20) CHECK (visibility IN ('PUBLIC','UNLISTED')),
    revision_number INTEGER NOT NULL DEFAULT 0 CHECK (revision_number >= 0),
    current_snapshot_id UUID,
    published_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE published_visual_snapshots (
    id UUID PRIMARY KEY,
    project_id UUID NOT NULL REFERENCES visual_publications(project_id),
    review_id UUID NOT NULL UNIQUE REFERENCES visual_publication_reviews(id),
    visibility VARCHAR(20) NOT NULL CHECK (visibility IN ('PUBLIC','UNLISTED')),
    renderer_version VARCHAR(80) NOT NULL,
    safe_payload JSONB NOT NULL CHECK (jsonb_typeof(safe_payload)='object' AND octet_length(safe_payload::text)<=3000000),
    published_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    UNIQUE(project_id,id)
);
ALTER TABLE visual_publications ADD CONSTRAINT fk_visual_current_snapshot
    FOREIGN KEY(project_id,current_snapshot_id) REFERENCES published_visual_snapshots(project_id,id);
CREATE TABLE document_visuals (
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    snapshot_id UUID NOT NULL REFERENCES published_visual_snapshots(id),
    position INTEGER NOT NULL CHECK(position BETWEEN 0 AND 9),
    PRIMARY KEY(document_id,snapshot_id), UNIQUE(document_id,position)
);
CREATE TABLE published_document_visuals (
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    snapshot_id UUID NOT NULL REFERENCES published_visual_snapshots(id),
    position INTEGER NOT NULL CHECK(position BETWEEN 0 AND 9),
    PRIMARY KEY(document_id,snapshot_id), UNIQUE(document_id,position)
);
