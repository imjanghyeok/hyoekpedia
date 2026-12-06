-- Review was a private workflow. Keep its marker and history when returning drafts to the editor.
ALTER TABLE documents DROP CONSTRAINT ck_documents_reviewed_revision;

UPDATE documents
SET lifecycle_status = 'DRAFT'
WHERE document_type = 'KNOWLEDGE' AND lifecycle_status = 'REVIEW';
