CREATE TABLE project_knowledge_links (
    project_id UUID NOT NULL REFERENCES projects(id),
    document_id UUID NOT NULL REFERENCES documents(id),
    position INTEGER NOT NULL CHECK (position >= 0 AND position < 50),
    PRIMARY KEY (project_id, document_id),
    UNIQUE (project_id, position)
);
CREATE TABLE published_project_knowledge_links (
    project_id UUID NOT NULL REFERENCES published_projects(project_id),
    document_id UUID NOT NULL REFERENCES documents(id),
    position INTEGER NOT NULL CHECK (position >= 0 AND position < 50),
    revoked BOOLEAN NOT NULL DEFAULT false,
    PRIMARY KEY (project_id, document_id),
    UNIQUE (project_id, position)
);
-- Reverse lookup starts at the public Knowledge identity, then rechecks Project eligibility.
CREATE INDEX idx_published_project_knowledge_document ON published_project_knowledge_links(document_id, project_id);
