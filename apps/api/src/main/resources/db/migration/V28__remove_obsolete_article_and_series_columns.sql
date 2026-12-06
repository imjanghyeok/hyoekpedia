-- Text revision rows retain their IDs, content, reason and timestamps.
ALTER TABLE document_revisions
    DROP COLUMN slug_snapshot,
    DROP COLUMN lifecycle_snapshot,
    DROP COLUMN visibility_snapshot,
    DROP COLUMN knowledge_maturity_snapshot,
    DROP COLUMN article_section_snapshot,
    DROP COLUMN created_by;

ALTER TABLE reading_paths
    DROP COLUMN published_revision,
    DROP COLUMN published;

-- Upgrade databases may still have old attachment rows. The clean baseline omits this table.
-- Preserve the previous delete behavior without requiring the application to query legacy tables.
ALTER TABLE published_document_assets
    DROP CONSTRAINT published_document_assets_document_id_asset_id_fkey,
    ADD FOREIGN KEY (document_id, asset_id) REFERENCES document_assets(document_id, id) ON DELETE CASCADE;
