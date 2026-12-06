package com.imjanghyeog.knowledgeos.visual.persistence;

import com.imjanghyeog.knowledgeos.visual.domain.VisualPublicationFailure;
import com.imjanghyeog.knowledgeos.visual.application.VisualPublicationService;

import java.util.List;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.visual.application.VisualProjectPage;
import com.imjanghyeog.knowledgeos.visual.application.SimulationEngine;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace;
import com.imjanghyeog.knowledgeos.visual.domain.VisualSimulation;
import com.imjanghyeog.knowledgeos.visual.VisualOutputSummary;
import com.imjanghyeog.knowledgeos.visual.application.VisualPublicationModels.PublicVisual;
import com.imjanghyeog.knowledgeos.visual.persistence.VisualPublicationStore.SnapshotRow;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class PublicVisualQuery {
    private static final String SLUG =
            "CASE WHEN s.review_id IS NULL THEN 'visual-' || s.id ELSE p.slug END";
    private static final String COLUMNS =
            "s.id,s.project_id,"
                    + SLUG
                    + " AS slug,'PUBLIC' AS visibility,s.renderer_version,"
                    + "s.safe_payload::text,s.published_at,s.published_at AS updated_at,s.revoked_at";
    private static final String OUTPUTS =
            " FROM published_visual_snapshots s JOIN visual_publications p ON p.project_id=s.project_id";
    private static final String STANDALONE =
            "p.current_snapshot_id IS NOT NULL AND p.visibility='PUBLIC' AND s.visibility='PUBLIC'";
    private static final String VISIBLE =
            """
            s.revoked_at IS NULL AND (
                (s.review_id IS NOT NULL AND %s)
                OR (s.review_id IS NULL AND EXISTS (
                    SELECT 1 FROM document_visuals links
                    JOIN public_articles a ON a.document_id=links.document_id
                    JOIN documents d ON d.id=a.document_id
                    JOIN visual_explanation_projects v
                        ON v.id=p.project_id AND v.owner_provider_id=d.owner_provider_id
                    WHERE links.snapshot_id=s.id
                ))
            )
            """
                    .formatted(STANDALONE);
    private final JdbcClient jdbc;
    private final VisualPublicationStore store;

    public PublicVisualQuery(JdbcClient jdbc, VisualPublicationStore store) {
        this.jdbc = jdbc;
        this.store = store;
    }

    public VisualProjectPage<PublicVisual> list(int page, int size) {
        bounds(page, size);
        String where =
                " WHERE s.revoked_at IS NULL AND " + STANDALONE + " AND p.current_snapshot_id=s.id";
        long total = jdbc.sql("SELECT count(*)" + OUTPUTS + where).query(Long.class).single();
        var rows =
                jdbc.sql(
                                "SELECT "
                                        + COLUMNS
                                        + OUTPUTS
                                        + where
                                        + " ORDER BY p.published_at DESC,s.id DESC LIMIT :size OFFSET :offset")
                        .param("size", size)
                        .param("offset", (long) page * size)
                        .query(SnapshotRow.class)
                        .list();
        return new VisualProjectPage<>(
                rows.stream().map(this::view).toList(),
                page,
                size,
                total,
                (int) ((total + size - 1) / size));
    }

    public PublicVisual get(String slug) {
        return view(
                jdbc.sql(
                                "SELECT "
                                        + COLUMNS
                                        + OUTPUTS
                                        + " WHERE ("
                                        + SLUG
                                        + ")=:slug AND "
                                        + VISIBLE
                                        + " AND (s.review_id IS NULL OR p.current_snapshot_id=s.id)")
                        .param("slug", slug)
                        .query(SnapshotRow.class)
                        .optional()
                        .orElseThrow(VisualPublicationFailure::missing));
    }

    public String svg(String slug, UUID snapshot, int position) {
        SnapshotRow row = findOutput(slug, snapshot);
        return VisualPublicationService.scene(store.decode(row.safePayload()), position).svg();
    }

    public SimulationTrace run(
            String slug, UUID snapshot, int position, int index, VisualSimulation.Input input) {
        SnapshotRow row = findOutput(slug, snapshot);
        var scene = VisualPublicationService.scene(store.decode(row.safePayload()), position);
        if (index < 0 || index >= scene.simulations().size()) {
            throw VisualPublicationFailure.missing();
        }
        var simulation = scene.simulations().get(index);
        if (!SimulationEngine.VERSION.equals(simulation.trace().version())) {
            throw new VisualPublicationFailure("UNSUPPORTED_SIMULATION_VERSION", 409);
        }
        return SimulationEngine.calculate(
                simulation.trace().kind(), input, simulation.width(), simulation.height());
    }

    private SnapshotRow findOutput(String slug, UUID snapshot) {
        return jdbc.sql(
                        "SELECT "
                                + COLUMNS
                                + OUTPUTS
                                + " WHERE s.id=:snapshot AND ("
                                + SLUG
                                + ")=:slug AND "
                                + VISIBLE)
                .param("slug", slug)
                .param("snapshot", snapshot)
                .query(SnapshotRow.class)
                .optional()
                .orElseThrow(VisualPublicationFailure::missing);
    }

    public VisualProjectPage<VisualOutputSummary> candidates(String owner, int page, int size) {
        bounds(page, size);
        String filter =
                " JOIN visual_explanation_projects v ON v.id=p.project_id WHERE v.owner_provider_id=:owner"
                        + " AND s.revoked_at IS NULL AND (s.review_id IS NULL OR ("
                        + STANDALONE
                        + " AND p.current_snapshot_id=s.id))";
        long total =
                jdbc.sql("SELECT count(*)" + OUTPUTS + filter)
                        .param("owner", owner)
                        .query(Long.class)
                        .single();
        var rows =
                jdbc.sql(
                                "SELECT s.id AS snapshot_id,"
                                        + SLUG
                                        + " AS slug,s.safe_payload->>'title' AS title,s.visibility,true AS eligible,s.renderer_version"
                                        + OUTPUTS
                                        + filter
                                        + " ORDER BY s.published_at DESC,s.id DESC LIMIT :size OFFSET :offset")
                        .param("owner", owner)
                        .param("size", size)
                        .param("offset", (long) page * size)
                        .query(VisualOutputSummary.class)
                        .list();
        return new VisualProjectPage<>(rows, page, size, total, (int) ((total + size - 1) / size));
    }

    public List<PublicVisual> document(String slug) {
        String doc =
                """
                 JOIN document_visuals links ON links.snapshot_id=s.id
                 JOIN public_articles ds ON ds.document_id=links.document_id
                 JOIN documents d ON d.id=ds.document_id
                 JOIN visual_explanation_projects v ON v.id=p.project_id AND v.owner_provider_id=d.owner_provider_id
                """;
        boolean visible =
                jdbc.sql(
                                """
                SELECT EXISTS(SELECT 1 FROM public_articles WHERE slug=:slug)
                """)
                        .param("slug", slug)
                        .query(Boolean.class)
                        .single();
        if (!visible) {
            throw VisualPublicationFailure.missing();
        }
        return jdbc
                .sql(
                        "SELECT "
                                + COLUMNS
                                + OUTPUTS
                                + doc
                                + " WHERE ds.slug=:slug AND s.revoked_at IS NULL"
                                + " AND (s.review_id IS NULL OR ("
                                + STANDALONE
                                + ")) ORDER BY links.position")
                .param("slug", slug)
                .query(SnapshotRow.class)
                .list()
                .stream()
                .map(this::view)
                .toList();
    }

    private PublicVisual view(SnapshotRow row) {
        var safe = store.decode(row.safePayload());
        return new PublicVisual(
                row.slug(),
                safe.title(),
                safe.summary(),
                row.visibility(),
                row.rendererVersion(),
                row.publishedAt(),
                row.updatedAt(),
                VisualPublicationService.sceneViews(
                        safe, "/api/public/visuals/" + row.slug() + "/snapshots/" + row.id()));
    }

    private static void bounds(int page, int size) {
        if (page < 0 || size < 1 || size > 100) {
            throw VisualPublicationFailure.invalid();
        }
    }
}
