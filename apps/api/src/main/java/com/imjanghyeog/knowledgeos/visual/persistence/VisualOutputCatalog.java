package com.imjanghyeog.knowledgeos.visual.persistence;

import java.util.UUID;
import com.imjanghyeog.knowledgeos.visual.VisualOutputSummary;
import com.imjanghyeog.knowledgeos.visual.VisualOutputs;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class VisualOutputCatalog implements VisualOutputs {
    private final JdbcClient jdbc;

    VisualOutputCatalog(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public boolean canAttach(String owner, UUID snapshot) {
        return jdbc.sql(
                        """
                    SELECT EXISTS(SELECT 1 FROM published_visual_snapshots s JOIN visual_publications p ON p.project_id=s.project_id
                     JOIN visual_explanation_projects v ON v.id=p.project_id WHERE s.id=:snapshot AND v.owner_provider_id=:owner
                     AND s.revoked_at IS NULL AND (s.review_id IS NULL OR
                          (p.current_snapshot_id IS NOT NULL AND p.visibility='PUBLIC' AND s.visibility='PUBLIC')))
                    """)
                .param("snapshot", snapshot)
                .param("owner", owner)
                .query(Boolean.class)
                .single();
    }

    @Override
    public VisualOutputSummary get(UUID snapshot) {
        return jdbc.sql(
                        """
                SELECT s.id AS snapshot_id,
                 CASE WHEN s.review_id IS NULL THEN 'visual-' || s.id ELSE p.slug END AS slug,
                 s.safe_payload->>'title' AS title,s.visibility,
                 (s.revoked_at IS NULL AND (s.review_id IS NULL OR
                  (p.current_snapshot_id IS NOT NULL AND p.visibility='PUBLIC' AND s.visibility='PUBLIC'))) AS eligible,
                 s.renderer_version
                FROM published_visual_snapshots s JOIN visual_publications p ON p.project_id=s.project_id WHERE s.id=:id
                """)
                .param("id", snapshot)
                .query(VisualOutputSummary.class)
                .single();
    }
}
