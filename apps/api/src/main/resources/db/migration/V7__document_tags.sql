CREATE TABLE tags (
    normalized_name VARCHAR(48) PRIMARY KEY,
    display_name VARCHAR(48) NOT NULL
);
CREATE TABLE document_tags (
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    normalized_name VARCHAR(48) NOT NULL REFERENCES tags(normalized_name),
    PRIMARY KEY (document_id, normalized_name)
);
CREATE TABLE published_document_tags (
    document_id UUID NOT NULL REFERENCES published_document_snapshots(document_id) ON DELETE CASCADE,
    normalized_name VARCHAR(48) NOT NULL REFERENCES tags(normalized_name),
    PRIMARY KEY (document_id, normalized_name)
);
-- Public filtering starts from a normalized tag and joins eligible snapshots.
CREATE INDEX idx_published_document_tags_name ON published_document_tags(normalized_name, document_id);
