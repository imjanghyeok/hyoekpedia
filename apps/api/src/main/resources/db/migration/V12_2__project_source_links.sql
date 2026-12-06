CREATE TABLE project_sources (
    project_id UUID NOT NULL REFERENCES projects(id),
    source_id UUID NOT NULL REFERENCES sources(id),
    position INTEGER NOT NULL CHECK (position >= 0 AND position < 20),
    PRIMARY KEY (project_id, source_id),
    UNIQUE (project_id, position)
);
