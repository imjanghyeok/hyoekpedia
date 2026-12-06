CREATE TABLE document_relations (
    source_document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    target_document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    position INTEGER NOT NULL CHECK (position BETWEEN 0 AND 5),
    PRIMARY KEY (source_document_id, position),
    UNIQUE (source_document_id, target_document_id),
    CHECK (source_document_id <> target_document_id)
);
CREATE TABLE published_document_relations (
    source_document_id UUID NOT NULL REFERENCES published_document_snapshots(document_id) ON DELETE CASCADE,
    target_document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    position INTEGER NOT NULL CHECK (position BETWEEN 0 AND 5),
    PRIMARY KEY (source_document_id, position),
    UNIQUE (source_document_id, target_document_id),
    CHECK (source_document_id <> target_document_id)
);
-- Reverse references support target removal/FK checks without scanning every source.
CREATE INDEX idx_document_relations_target ON document_relations(target_document_id);
CREATE INDEX idx_published_document_relations_target ON published_document_relations(target_document_id);
