-- Keep metadata already stored by older versions while allowing new text-only revisions.
ALTER TABLE document_revisions
    ALTER COLUMN lifecycle_snapshot DROP NOT NULL,
    ALTER COLUMN visibility_snapshot DROP NOT NULL,
    ALTER COLUMN created_by DROP NOT NULL;
