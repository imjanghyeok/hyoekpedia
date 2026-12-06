-- A saved visual output does not pass through a standalone publication review.
ALTER TABLE published_visual_snapshots
    ALTER COLUMN review_id DROP NOT NULL,
    DROP CONSTRAINT published_visual_snapshots_visibility_check,
    ADD CONSTRAINT ck_visual_snapshot_visibility CHECK (
        (review_id IS NULL AND visibility = 'PRIVATE')
        OR (review_id IS NOT NULL AND visibility IN ('PUBLIC', 'UNLISTED'))
    );

-- An output export is public only when a currently public article references it.
CREATE INDEX idx_published_document_visuals_snapshot
    ON published_document_visuals (snapshot_id, document_id);
