package com.imjanghyeog.knowledgeos.visual.application;

import com.imjanghyeog.knowledgeos.visual.persistence.VisualPublicationStore;
import com.imjanghyeog.knowledgeos.visual.domain.VisualPublicationFailure;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.visual.application.SafeVisualSvgRenderer;
import com.imjanghyeog.knowledgeos.visual.application.VisualProjectService;
import com.imjanghyeog.knowledgeos.visual.VisualOutputSummary;
import com.imjanghyeog.knowledgeos.visual.VisualOutputs;
import com.imjanghyeog.knowledgeos.visual.application.VisualPublicationModels.PublishRequest;
import com.imjanghyeog.knowledgeos.visual.application.VisualPublicationModels.ReviewRequest;
import com.imjanghyeog.knowledgeos.visual.application.VisualPublicationModels.ReviewView;
import com.imjanghyeog.knowledgeos.visual.application.VisualPublicationModels.SafePayload;
import com.imjanghyeog.knowledgeos.visual.application.VisualPublicationModels.SafeScene;
import com.imjanghyeog.knowledgeos.visual.application.VisualPublicationModels.SceneView;
import com.imjanghyeog.knowledgeos.visual.application.VisualPublicationModels.State;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class VisualPublicationService {
    private final JdbcClient jdbc;
    private final VisualPublicationStore store;
    private final VisualProjectService projects;
    private final VisualOutputService outputRenderer;
    private final VisualOutputs outputs;

    public VisualPublicationService(
            JdbcClient jdbc,
            VisualPublicationStore store,
            VisualProjectService projects,
            VisualOutputService outputRenderer,
            VisualOutputs outputs) {
        this.jdbc = jdbc;
        this.store = store;
        this.projects = projects;
        this.outputRenderer = outputRenderer;
        this.outputs = outputs;
    }

    @Transactional(readOnly = true)
    public State state(String owner, UUID id) {
        store.ownedRevision(owner, id, false);
        var row =
                jdbc.sql(
                                "SELECT revision_number,slug,visibility,current_snapshot_id FROM visual_publications WHERE project_id=:id")
                        .param("id", id)
                        .query(StateRow.class)
                        .optional();
        if (row.isEmpty()) {
            return new State(0, null, null, null);
        }
        StateRow value = row.get();
        VisualOutputSummary snapshot =
                value.currentSnapshotId() == null ? null : outputs.get(value.currentSnapshotId());
        return new State(value.revisionNumber(), value.slug(), value.visibility(), snapshot);
    }

    @Transactional
    public ReviewView review(String owner, UUID id, ReviewRequest input, String correlation) {
        if (input == null) {
            throw VisualPublicationFailure.invalid();
        }
        int current = store.ownedRevision(owner, id, true);
        if (input.expectedProjectRevisionNumber() == null
                || input.expectedProjectRevisionNumber() != current) {
            throw VisualPublicationFailure.stale();
        }
        if (input.revisionNumber() == null
                || input.revisionNumber() < 1
                || input.scenes() == null
                || input.scenes().isEmpty()
                || input.scenes().size() > 10
                || input.scenes().stream().anyMatch(java.util.Objects::isNull)) {
            throw VisualPublicationFailure.invalid();
        }
        String title = text(input.title(), 200);
        String summary = text(input.summary(), 2000);
        String slug = input.slug();
        if (slug == null
                || slug.length() > 120
                || !slug.matches("[a-z0-9]+(?:-[a-z0-9]+)*")
                || !"PUBLIC".equals(input.visibility())) {
            throw VisualPublicationFailure.invalid();
        }
        String stable =
                jdbc.sql(
                                "SELECT slug FROM visual_publications WHERE project_id=:id AND slug IS NOT NULL")
                        .param("id", id)
                        .query(String.class)
                        .optional()
                        .orElse(null);
        if (stable != null && !stable.equals(slug)) {
            throw VisualPublicationFailure.invalid();
        }
        var source = projects.getRevision(owner, id, input.revisionNumber()).project().scenes();
        var indexes = new HashSet<Integer>();
        List<SafeScene> scenes = new ArrayList<>();
        for (var selected : input.scenes()) {
            if (selected.sceneIndex() < 0
                    || selected.sceneIndex() >= source.size()
                    || !indexes.add(selected.sceneIndex())) {
                throw VisualPublicationFailure.invalid();
            }
            var selectedScene = source.get(selected.sceneIndex());
            scenes.add(
                    outputRenderer.renderScene(
                            selectedScene,
                            text(selected.caption(), 500),
                            text(selected.transcript(), 5000)));
        }
        UUID review = UUID.randomUUID();
        SafePayload safe = new SafePayload(title, summary, slug, input.visibility(), scenes);
        jdbc.sql(
                        """
                INSERT INTO visual_publication_reviews(id,project_id,selected_revision_number,project_revision_number,renderer_version,safe_payload,created_at)
                VALUES(:review,:id,:selected,:current,:renderer,CAST(:payload AS jsonb),now())
                """)
                .param("review", review)
                .param("id", id)
                .param("selected", input.revisionNumber())
                .param("current", current)
                .param("renderer", SafeVisualSvgRenderer.VERSION)
                .param("payload", store.encode(safe))
                .update();
        return new ReviewView(
                review,
                current,
                input.revisionNumber(),
                SafeVisualSvgRenderer.VERSION,
                title,
                summary,
                slug,
                input.visibility(),
                sceneViews(
                        safe,
                        "/api/workspace/visual-projects/" + id + "/publication/reviews/" + review));
    }

    @Transactional(readOnly = true)
    public String reviewSvg(String owner, UUID id, UUID review, int position) {
        store.ownedRevision(owner, id, false);
        SafePayload payload =
                store.decode(
                        jdbc.sql(
                                        "SELECT safe_payload::text FROM visual_publication_reviews WHERE id=:review AND project_id=:id")
                                .param("review", review)
                                .param("id", id)
                                .query(String.class)
                                .optional()
                                .orElseThrow(VisualPublicationFailure::missing));
        return scene(payload, position).svg();
    }

    @Transactional
    public State publish(String owner, UUID id, PublishRequest input, String correlation) {
        if (input == null) {
            throw VisualPublicationFailure.invalid();
        }
        int projectRevision = store.ownedRevision(owner, id, true);
        State current = state(owner, id);
        expected(input.expectedPublicationRevisionNumber(), current.publicationRevisionNumber());
        if (input.reviewId() == null) {
            throw VisualPublicationFailure.invalid();
        }
        ReviewRow review =
                jdbc.sql(
                                "SELECT project_revision_number,renderer_version,safe_payload::text,consumed_at FROM visual_publication_reviews WHERE id=:review AND project_id=:id FOR UPDATE")
                        .param("review", input.reviewId())
                        .param("id", id)
                        .query(ReviewRow.class)
                        .optional()
                        .orElseThrow(VisualPublicationFailure::missing);
        if (review.consumedAt() != null
                || review.projectRevisionNumber() != projectRevision
                || !review.rendererVersion().equals(SafeVisualSvgRenderer.VERSION)) {
            throw VisualPublicationFailure.stale();
        }
        SafePayload safe = store.decode(review.safePayload());
        if (!"PUBLIC".equals(safe.visibility())) {
            throw VisualPublicationFailure.invalid();
        }
        if (current.slug() != null && !current.slug().equals(safe.slug())) {
            throw VisualPublicationFailure.stale();
        }
        try {
            jdbc.sql(
                            "INSERT INTO visual_publications(project_id,slug,updated_at) VALUES(:id,:slug,now()) ON CONFLICT(project_id) DO UPDATE SET slug=COALESCE(visual_publications.slug,EXCLUDED.slug)")
                    .param("id", id)
                    .param("slug", safe.slug())
                    .update();
        } catch (DuplicateKeyException exception) {
            throw new VisualPublicationFailure("VISUAL_SLUG_CONFLICT", 409);
        }
        UUID snapshot = UUID.randomUUID();
        jdbc.sql(
                        """
                INSERT INTO published_visual_snapshots(id,project_id,review_id,visibility,renderer_version,safe_payload,published_at)
                VALUES(:snapshot,:id,:review,:visibility,:renderer,CAST(:payload AS jsonb),now())
                """)
                .param("snapshot", snapshot)
                .param("id", id)
                .param("review", input.reviewId())
                .param("visibility", safe.visibility())
                .param("renderer", review.rendererVersion())
                .param("payload", review.safePayload())
                .update();
        jdbc.sql(
                        """
                UPDATE visual_publications SET current_snapshot_id=:snapshot,visibility=:visibility,revision_number=revision_number+1,
                 published_at=COALESCE(published_at,now()),updated_at=now() WHERE project_id=:id
                """)
                .param("snapshot", snapshot)
                .param("visibility", safe.visibility())
                .param("id", id)
                .update();
        jdbc.sql("UPDATE visual_publication_reviews SET consumed_at=now() WHERE id=:review")
                .param("review", input.reviewId())
                .update();
        return state(owner, id);
    }

    @Transactional
    public State unpublish(String owner, UUID id, Integer revision, String correlation) {
        store.ownedRevision(owner, id, true);
        State current = state(owner, id);
        expected(revision, current.publicationRevisionNumber());
        if (current.currentSnapshot() == null) {
            throw VisualPublicationFailure.invalid();
        }
        revokeSnapshots(id);
        jdbc.sql(
                        "UPDATE visual_publications SET current_snapshot_id=NULL,revision_number=revision_number+1,updated_at=now() WHERE project_id=:id")
                .param("id", id)
                .update();
        return state(owner, id);
    }

    private void revokeSnapshots(UUID id) {
        jdbc.sql(
                        "UPDATE published_visual_snapshots SET revoked_at=now() WHERE project_id=:id AND review_id IS NOT NULL AND revoked_at IS NULL")
                .param("id", id)
                .update();
    }

    public static List<SceneView> sceneViews(SafePayload safe, String prefix) {
        List<SceneView> result = new ArrayList<>();
        for (int i = 0; i < safe.scenes().size(); i++) {
            SafeScene scene = safe.scenes().get(i);
            result.add(
                    new SceneView(
                            i,
                            scene.caption(),
                            scene.transcript(),
                            prefix + "/scenes/" + i + "/export.svg",
                            scene.motion(),
                            scene.contentHeight(),
                            scene.interactions(),
                            scene.plots(),
                            scene.simulations()));
        }
        return result;
    }

    public static SafeScene scene(SafePayload safe, int position) {
        if (position < 0 || position >= safe.scenes().size()) {
            throw VisualPublicationFailure.missing();
        }
        return safe.scenes().get(position);
    }

    private static String text(String value, int limit) {
        if (value == null
                || value.isBlank()
                || value.length() > limit
                || value.codePoints().anyMatch(c -> c == 0 || c >= 0xd800 && c <= 0xdfff)) {
            throw VisualPublicationFailure.invalid();
        }
        return value.strip();
    }

    private static void expected(Integer expected, int actual) {
        if (expected == null || expected < 0) {
            throw VisualPublicationFailure.invalid();
        }
        if (expected != actual) {
            throw VisualPublicationFailure.stale();
        }
    }

    private record StateRow(
            int revisionNumber, String slug, String visibility, UUID currentSnapshotId) {}

    private record ReviewRow(
            int projectRevisionNumber,
            String rendererVersion,
            String safePayload,
            Instant consumedAt) {}
}
