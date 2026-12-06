package com.imjanghyeog.knowledgeos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import com.imjanghyeog.knowledgeos.visual.application.VisualProjectRevisionSummary;
import com.imjanghyeog.knowledgeos.visual.application.VisualProjectService;
import com.imjanghyeog.knowledgeos.visual.application.VisualProjectService.CreateVisualProject;
import com.imjanghyeog.knowledgeos.visual.application.VisualProjectView;
import com.imjanghyeog.knowledgeos.visual.domain.VisualAnimation;
import com.imjanghyeog.knowledgeos.visual.domain.VisualAnimationProperty;
import com.imjanghyeog.knowledgeos.visual.domain.VisualAnimationTargetType;
import com.imjanghyeog.knowledgeos.visual.domain.VisualConnection;
import com.imjanghyeog.knowledgeos.visual.domain.VisualElement;
import com.imjanghyeog.knowledgeos.visual.domain.VisualElementType;
import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationErrorCode;
import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationException;
import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationProject;
import com.imjanghyeog.knowledgeos.visual.domain.VisualProjectLifecycle;
import com.imjanghyeog.knowledgeos.visual.domain.VisualProjectVisibility;
import com.imjanghyeog.knowledgeos.visual.domain.VisualScene;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@Testcontainers
@ActiveProfiles("production")
@SpringBootTest(
        properties = {
            "DB_URL=jdbc:postgresql://invalid/overridden-by-service-connection",
            "DB_USERNAME=test",
            "DB_PASSWORD=test",
            "knowledge-os.identity.owner-id=123456",
            "knowledge-os.identity.application-base-url=https://knowledge.example.test",
            "knowledge-os.identity.owner-password-hash=$2a$12$a8XEjZMky1WnEzUMGIInSeed0fiiG8nDQRyKSJIukYtJNHmlSZMFS"
        })
class VisualProjectPersistenceIntegrationTests {

    private static final String OWNER = "123456";
    private static final String OTHER_OWNER = "999999";

    @Container @ServiceConnection
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.4-alpine");

    @Autowired private VisualProjectService service;
    @Autowired private JdbcClient jdbcClient;

    @BeforeEach
    void clearVisualProjects() {
        jdbcClient
                .sql("DELETE FROM audit_events WHERE target_type = 'VISUAL_EXPLANATION_PROJECT'")
                .update();
        jdbcClient.sql("DELETE FROM published_visual_snapshots").update();
        jdbcClient.sql("DELETE FROM visual_publications").update();
        jdbcClient.sql("DELETE FROM visual_explanation_project_revisions").update();
        jdbcClient.sql("DELETE FROM visual_explanation_projects").update();
    }

    @Test
    void v4MigrationAppliesAndPostgresEnforcesPrivateVersionedPayload() {
        Integer applied =
                jdbcClient
                        .sql(
                                """
                        SELECT COUNT(*) FROM flyway_schema_history WHERE version = '4' AND success = true
                        """)
                        .query(Integer.class)
                        .single();
        assertThat(applied).isEqualTo(1);

        assertThatThrownBy(
                        () ->
                                jdbcClient
                                        .sql(
                                                """
                        INSERT INTO visual_explanation_projects (
                            id, owner_provider_id, schema_version, project_json, lifecycle_status,
                            visibility, current_revision_number, created_at, updated_at
                        ) VALUES (
                            gen_random_uuid(), '123456', 1, '{"schemaVersion":1}'::jsonb, 'DRAFT',
                            'PUBLIC', 1, now(), now()
                        )
                        """)
                                        .update())
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void ownerCreatesListsAndReadsPrivateProjectAndRevisionMetadata() {
        VisualExplanationProject requested = project(UUID.randomUUID(), "private-body-marker");
        VisualProjectView created =
                service.create(OWNER, createCommand(requested), "create-correlation");
        VisualExplanationProject project = created.project();

        assertThat(created.lifecycle()).isEqualTo(VisualProjectLifecycle.DRAFT);
        assertThat(created.visibility()).isEqualTo(VisualProjectVisibility.PRIVATE);
        assertThat(created.currentRevisionNumber()).isEqualTo(1);
        assertThat(created.project()).isEqualTo(project);
        assertThat(service.list(OWNER, 0, 20).items())
                .singleElement()
                .satisfies(
                        summary -> {
                            assertThat(summary.id()).isEqualTo(project.id());
                            assertThat(summary.visibility())
                                    .isEqualTo(VisualProjectVisibility.PRIVATE);
                        });
        assertThat(service.get(OWNER, project.id()).project()).isEqualTo(project);

        List<VisualProjectRevisionSummary> revisionSummaries =
                service.listRevisions(OWNER, project.id(), 0, 20).items();
        assertThat(revisionSummaries)
                .singleElement()
                .satisfies(
                        revision -> {
                            assertThat(revision.revisionNumber()).isEqualTo(1);
                            assertThat(revision.changeReason()).isEqualTo("Initial creation");
                        });
        assertThat(service.getRevision(OWNER, project.id(), 1).project()).isEqualTo(project);

        assertThat(service.list(OTHER_OWNER, 0, 20).items()).isEmpty();
        assertThatThrownBy(() -> service.get(OTHER_OWNER, project.id()))
                .isInstanceOfSatisfying(
                        VisualExplanationException.class,
                        exception ->
                                assertThat(exception.code())
                                        .isEqualTo(VisualExplanationErrorCode.PROJECT_NOT_FOUND));
    }

    @Test
    void acceptedUpdateAppendsImmutableRevisionAndStaleUpdateCannotOverwrite() {
        VisualProjectView created =
                service.create(
                        OWNER,
                        createCommand(project(UUID.randomUUID(), "initial-private-body")),
                        "create-correlation");
        UUID id = created.id();
        VisualExplanationProject initial = created.project();
        VisualExplanationProject updated = project(id, "accepted-private-body");

        VisualProjectView result =
                service.update(OWNER, id, 1, updated, "Clarified flow", "update-correlation");

        assertThat(result.currentRevisionNumber()).isEqualTo(2);
        assertThat(result.project()).isEqualTo(updated);
        assertThat(service.getRevision(OWNER, id, 1).project()).isEqualTo(initial);
        assertThat(service.getRevision(OWNER, id, 2).project()).isEqualTo(updated);

        VisualExplanationProject stale = project(id, "stale-private-body");
        assertThatThrownBy(() -> service.update(OWNER, id, 1, stale, "Stale", "stale-correlation"))
                .isInstanceOfSatisfying(
                        VisualExplanationException.class,
                        exception ->
                                assertThat(exception.code())
                                        .isEqualTo(
                                                VisualExplanationErrorCode.STALE_PROJECT_REVISION));
        assertThat(service.get(OWNER, id).project()).isEqualTo(updated);
        assertThat(service.listRevisions(OWNER, id, 0, 20).totalElements()).isEqualTo(2);
    }

    @Test
    void concurrentUpdatesWithSameExpectedRevisionAllowExactlyOneWriter() throws Exception {
        UUID id =
                service.create(
                                OWNER,
                                createCommand(project(UUID.randomUUID(), "initial")),
                                "create-correlation")
                        .id();
        CountDownLatch start = new CountDownLatch(1);

        try (ExecutorService executor = Executors.newFixedThreadPool(2)) {
            Future<UpdateResult> first =
                    executor.submit(() -> updateAfter(start, id, "writer-one", "First writer"));
            Future<UpdateResult> second =
                    executor.submit(() -> updateAfter(start, id, "writer-two", "Second writer"));
            start.countDown();

            assertThat(List.of(first.get(), second.get()))
                    .extracting(UpdateResult::errorCode)
                    .containsExactlyInAnyOrder(
                            null, VisualExplanationErrorCode.STALE_PROJECT_REVISION);
        }

        assertThat(service.get(OWNER, id).currentRevisionNumber()).isEqualTo(2);
        assertThat(service.listRevisions(OWNER, id, 0, 20).totalElements()).isEqualTo(2);
    }

    @Test
    void editingVisualsKeepsRevisionSummariesWithoutAddingAuditRows() {
        UUID requestedId = UUID.randomUUID();
        String initialMarker = "never-log-initial-body";
        String updatedMarker = "never-log-updated-body";
        UUID id =
                service.create(
                                OWNER,
                                createCommand(project(requestedId, initialMarker)),
                                "create-correlation")
                        .id();
        service.update(
                OWNER, id, 1, project(id, updatedMarker), "Safe reason", "update-correlation");

        assertThat(
                        jdbcClient
                                .sql("SELECT count(*) FROM audit_events WHERE target_id = :id")
                                .param("id", id)
                                .query(Long.class)
                                .single())
                .isZero();
        assertThat(service.listRevisions(OWNER, id, 0, 20).items())
                .extracting(VisualProjectRevisionSummary::changeReason)
                .containsExactly("Safe reason", "Initial creation");
    }

    private UpdateResult updateAfter(
            CountDownLatch start, UUID id, String bodyMarker, String reason)
            throws InterruptedException {
        start.await();
        try {
            service.update(OWNER, id, 1, project(id, bodyMarker), reason, "update-correlation");
            return new UpdateResult(null);
        } catch (VisualExplanationException exception) {
            return new UpdateResult(exception.code());
        }
    }

    private static VisualExplanationProject project(UUID id, String bodyMarker) {
        List<VisualElement> elements =
                List.of(
                        new VisualElement(
                                "node-1",
                                VisualElementType.SEMANTIC_NODE,
                                bodyMarker,
                                80,
                                230,
                                220,
                                116,
                                1,
                                false,
                                false),
                        new VisualElement(
                                "node-2",
                                VisualElementType.SEMANTIC_NODE,
                                "Server",
                                780,
                                230,
                                220,
                                116,
                                2,
                                false,
                                false));
        List<VisualConnection> connections =
                List.of(new VisualConnection("connection-1", "node-1", "node-2"));
        List<VisualAnimation> animations =
                List.of(
                        new VisualAnimation(
                                "animation-1",
                                VisualAnimationTargetType.CONNECTION,
                                "connection-1",
                                VisualAnimationProperty.CONNECTION_PROGRESS,
                                500,
                                1_000));
        VisualScene scene =
                new VisualScene("scene-1", 1080, 1920, 5_000, elements, connections, animations);
        return new VisualExplanationProject(1, id, List.of(scene));
    }

    private static CreateVisualProject createCommand(VisualExplanationProject project) {
        return new CreateVisualProject(project.schemaVersion(), project.scenes());
    }

    private record UpdateResult(VisualExplanationErrorCode errorCode) {}
}
