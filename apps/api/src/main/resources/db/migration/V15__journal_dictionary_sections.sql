-- Existing native articles become Journal without rewriting their content or history.
ALTER TABLE documents ADD COLUMN article_section VARCHAR(20) DEFAULT 'JOURNAL';
UPDATE documents SET article_section = NULL WHERE document_type = 'NOTE';
ALTER TABLE documents ADD CONSTRAINT ck_documents_article_section CHECK (
    (article_section IS NULL OR article_section IN ('JOURNAL', 'DICTIONARY'))
    AND (document_type <> 'KNOWLEDGE' OR article_section IS NOT NULL)
);
ALTER TABLE document_revisions ADD COLUMN article_section_snapshot VARCHAR(20);
UPDATE document_revisions r SET article_section_snapshot = 'JOURNAL'
FROM documents d WHERE d.id = r.document_id AND d.document_type = 'KNOWLEDGE';
ALTER TABLE document_revisions ADD CONSTRAINT ck_revisions_article_section CHECK (
    article_section_snapshot IS NULL OR article_section_snapshot IN ('JOURNAL', 'DICTIONARY')
);
ALTER TABLE published_document_snapshots ADD COLUMN article_section VARCHAR(20) NOT NULL DEFAULT 'JOURNAL';
ALTER TABLE published_document_snapshots ADD CONSTRAINT ck_published_article_section CHECK (
    article_section IN ('JOURNAL', 'DICTIONARY')
);
