-- Stop before changing anonymous reads when a deployed database contains unpublished link edits.
DO $$
BEGIN
    IF EXISTS (
        WITH current_links AS (
            SELECT 'tag' AS kind, document_id, normalized_name AS reference, 0 AS position FROM document_tags
            UNION ALL SELECT 'asset', document_id, asset_id::text, 0 FROM working_document_assets
            UNION ALL SELECT 'visual', document_id, snapshot_id::text, position FROM document_visuals
            UNION ALL SELECT 'related', source_document_id, target_document_id::text, position FROM document_relations
            UNION ALL SELECT 'prerequisite', target_document_id, source_document_id::text, position FROM document_prerequisites
            UNION ALL SELECT 'removed', source_document_id, target_document_id::text, 0
                FROM document_connection_suppressions WHERE scope = 'WORKING'
        ), prior_links AS (
            SELECT 'tag' AS kind, document_id, normalized_name AS reference, 0 AS position FROM published_document_tags
            UNION ALL SELECT 'asset', document_id, asset_id::text, 0 FROM published_document_assets
            UNION ALL SELECT 'visual', document_id, snapshot_id::text, position FROM published_document_visuals
            UNION ALL SELECT 'related', source_document_id, target_document_id::text, position FROM published_document_relations
            UNION ALL SELECT 'prerequisite', target_document_id, source_document_id::text, position FROM published_document_prerequisites
            UNION ALL SELECT 'removed', source_document_id, target_document_id::text, 0
                FROM document_connection_suppressions WHERE scope = 'PUBLISHED'
        ), differences AS (
            (SELECT * FROM current_links EXCEPT SELECT * FROM prior_links)
            UNION ALL
            (SELECT * FROM prior_links EXCEPT SELECT * FROM current_links)
        )
        SELECT 1 FROM differences JOIN public_articles USING (document_id)
    ) THEN
        RAISE EXCEPTION 'Existing public article links require reconciliation before switching to current article reads';
    END IF;
END $$;

ALTER TABLE working_document_assets RENAME TO document_asset_references;
CREATE INDEX idx_document_visuals_snapshot ON document_visuals (snapshot_id, document_id);

CREATE OR REPLACE VIEW effective_document_connections AS
WITH manual AS (
    SELECT source_document_id,target_document_id,'WORKING'::varchar AS scope,position FROM document_relations
    UNION ALL
    SELECT r.source_document_id,r.target_document_id,'PUBLISHED'::varchar,r.position
    FROM document_relations r JOIN public_articles p ON p.document_id=r.source_document_id
), candidates AS (
    SELECT source_document_id,target_document_id,scope,0 AS priority,position AS ordering,'' AS slug FROM manual
    UNION ALL
    SELECT a.source_document_id,a.target_document_id,a.scope,
           CASE WHEN a.reason='LINK' THEN 1 ELSE 2 END,-a.weight,d.slug
    FROM automatic_document_connections a JOIN documents d ON d.id=a.target_document_id
    WHERE NOT EXISTS (
        SELECT 1 FROM manual m WHERE m.source_document_id=a.source_document_id
          AND m.scope=a.scope AND m.target_document_id=a.target_document_id
    )
    AND NOT EXISTS (
        SELECT 1 FROM document_connection_suppressions s WHERE s.source_document_id=a.source_document_id
          AND s.scope='WORKING' AND s.target_document_id=a.target_document_id
    )
    AND (
        a.scope='WORKING' OR EXISTS (
            SELECT 1 FROM public_articles p WHERE p.document_id=a.source_document_id
              AND p.published_revision_number=a.input_revision
        )
    )
), ranked AS (
    SELECT source_document_id,target_document_id,scope,
           row_number() OVER(PARTITION BY source_document_id,scope ORDER BY priority,ordering,slug,target_document_id)-1 AS position
    FROM candidates
)
SELECT * FROM ranked WHERE position<6;
