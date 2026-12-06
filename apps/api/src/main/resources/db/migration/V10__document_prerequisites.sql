-- A source is PREREQUISITE_OF B target. B owns the editable ordered incoming edges.
-- V8 related links and their order are preserved without reinterpretation.
CREATE TABLE document_prerequisites (
    source_document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    target_document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    position INTEGER NOT NULL CHECK (position >= 0 AND position < 20),
    PRIMARY KEY (source_document_id,target_document_id),
    UNIQUE(target_document_id,position),
    CHECK (source_document_id <> target_document_id)
);
CREATE TABLE published_document_prerequisites (
    source_document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    target_document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    position INTEGER NOT NULL CHECK (position >= 0 AND position < 20),
    PRIMARY KEY (source_document_id,target_document_id),
    UNIQUE(target_document_id,position),
    CHECK (source_document_id <> target_document_id)
);
