package com.imjanghyeog.knowledgeos.project.application;

import com.imjanghyeog.knowledgeos.project.domain.ProjectFailure;
import com.imjanghyeog.knowledgeos.project.persistence.ProjectPublicReferenceQuery;
import com.imjanghyeog.knowledgeos.project.domain.ProjectShowcase;

import com.imjanghyeog.knowledgeos.project.persistence.ProjectPublicReferenceQuery.Eligible;
import com.imjanghyeog.knowledgeos.project.application.PublicProjectModels.Preview;
import com.imjanghyeog.knowledgeos.project.application.PublicProjectModels.Publish;
import com.imjanghyeog.knowledgeos.project.application.PublicProjectModels.State;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(isolation = Isolation.REPEATABLE_READ)
public class ProjectPublicationService {

    private record LinkedReference(UUID id, Eligible reference) {}

    private record Candidate(
            ProjectModels.Project project,
            ProjectShowcase.Content showcase,
            List<LinkedReference> knowledge,
            String fingerprint) {
        PublicProjectModels.Project view() {
            return new PublicProjectModels.Project(
                    project.slug(),
                    project.name(),
                    project.summary(),
                    project.roleDescription(),
                    project.periodStart(),
                    project.periodEnd(),
                    project.repositoryUrl(),
                    knowledge.stream().map(k -> k.reference().view()).toList(),
                    null,
                    project.updatedAt(),
                    showcase);
        }
    }

    private final JdbcClient jdbc;
    private final ProjectService projects;
    private final ProjectPublicReferenceQuery references;
    private final ProjectShowcaseService showcases;

    public ProjectPublicationService(
            JdbcClient jdbc,
            ProjectService projects,
            ProjectPublicReferenceQuery references,
            ProjectShowcaseService showcases) {
        this.jdbc = jdbc;
        this.projects = projects;
        this.references = references;
        this.showcases = showcases;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Preview preview(String owner, UUID id) {
        Candidate candidate = candidate(owner, id);
        return new Preview(
                candidate.view(),
                candidate.project().currentRevisionNumber(),
                candidate.fingerprint(),
                List.of("공개 대상 프로젝트·역할·저장소와 아래 문구를 직접 확인하세요. URL 존재는 공개 저장소임을 뜻하지 않습니다."));
    }

    @Transactional(readOnly = true)
    public State state(String owner, UUID id) {
        projects.requireOwned(id, owner);
        return jdbc.sql(
                        "SELECT active,published_revision_number,published_at FROM published_projects WHERE project_id=:id")
                .param("id", id)
                .query(
                        (r, n) ->
                                new State(
                                        r.getBoolean("active"),
                                        r.getInt("published_revision_number"),
                                        r.getTimestamp("published_at").toInstant()))
                .optional()
                .orElse(new State(false, null, null));
    }

    public State publish(String owner, UUID id, Publish input, String correlation) {
        if (input == null
                || !input.ownerAttestsPublic()
                || input.fingerprint() == null
                || input.fingerprint().length() != 64
                || !input.fingerprint().matches("[0-9a-f]{64}")) {
            throw new ProjectFailure(400, "PROJECT_PUBLICATION_REVIEW_REQUIRED");
        }
        lock(owner, id, input.expectedRevisionNumber());
        Candidate c = candidate(owner, id);
        if (!MessageDigest.isEqual(
                c.fingerprint().getBytes(StandardCharsets.UTF_8),
                input.fingerprint().getBytes(StandardCharsets.UTF_8))) {
            throw new ProjectFailure(409, "PROJECT_PUBLICATION_PREVIEW_STALE");
        }
        var project = c.project();
        int revision = project.currentRevisionNumber() + 1;
        jdbc.sql(
                        """
            INSERT INTO published_projects(project_id,slug,name,summary,role_description,period_start,period_end,repository_url,
              published_revision_number,published_at,updated_at,active,owner_attests_public,reviewed_by)
            VALUES(:id,:slug,:name,:summary,:role,:start,:end,:repository,:revision,now(),now(),true,true,:owner)
            ON CONFLICT(project_id) DO UPDATE SET name=EXCLUDED.name,summary=EXCLUDED.summary,role_description=EXCLUDED.role_description,
              period_start=EXCLUDED.period_start,period_end=EXCLUDED.period_end,repository_url=EXCLUDED.repository_url,
              published_revision_number=EXCLUDED.published_revision_number,updated_at=now(),active=true,owner_attests_public=true,reviewed_by=EXCLUDED.reviewed_by
            """)
                .param("id", id)
                .param("owner", owner)
                .param("slug", project.slug())
                .param("name", project.name())
                .param("summary", project.summary())
                .param("role", project.roleDescription())
                .param("start", project.periodStart())
                .param("end", project.periodEnd())
                .param("repository", project.repositoryUrl())
                .param("revision", revision)
                .update();
        jdbc.sql(
                        "UPDATE published_projects SET showcase_json=(SELECT showcase_json FROM projects WHERE id=:id) WHERE project_id=:id")
                .param("id", id)
                .update();
        jdbc.sql("DELETE FROM published_project_knowledge_links WHERE project_id=:id")
                .param("id", id)
                .update();
        for (int position = 0; position < c.knowledge().size(); position++) {
            jdbc.sql(
                            "INSERT INTO published_project_knowledge_links(project_id,document_id,position) VALUES(:project,:document,:position)")
                    .param("project", id)
                    .param("document", c.knowledge().get(position).id())
                    .param("position", position)
                    .update();
        }
        advanceRevision(id);
        return state(owner, id);
    }

    public State unpublish(String owner, UUID id, Integer revision, String correlation) {
        lock(owner, id, revision);
        jdbc.sql("UPDATE published_projects SET active=false WHERE project_id=:id")
                .param("id", id)
                .update();
        advanceRevision(id);
        return state(owner, id);
    }

    private Candidate candidate(String owner, UUID id) {
        var project = projects.requireOwned(id, owner);
        if (project.archived() || !project.visibility().equals("PUBLIC")) {
            throw new ProjectFailure(409, "PROJECT_NOT_PUBLIC_CANDIDATE");
        }
        StringBuilder fingerprint =
                new StringBuilder(id.toString())
                        .append(':')
                        .append(project.currentRevisionNumber());
        List<LinkedReference> knowledge = new ArrayList<>();
        for (UUID document :
                jdbc.sql(
                                "SELECT document_id FROM project_knowledge_links WHERE project_id=:id ORDER BY position")
                        .param("id", id)
                        .query(UUID.class)
                        .list()) {
            var ref = references.find(document);
            fingerprint
                    .append("|K:")
                    .append(document)
                    .append(':')
                    .append(ref.map(Eligible::revision).orElse(0));
            ref.ifPresent(value -> knowledge.add(new LinkedReference(document, value)));
        }
        try {
            return new Candidate(
                    project,
                    showcases.read(id),
                    knowledge,
                    HexFormat.of()
                            .formatHex(
                                    MessageDigest.getInstance("SHA-256")
                                            .digest(
                                                    fingerprint
                                                            .toString()
                                                            .getBytes(StandardCharsets.UTF_8))));
        } catch (NoSuchAlgorithmException error) {
            throw new IllegalStateException("Required digest unavailable", error);
        }
    }

    private void lock(String owner, UUID id, Integer revision) {
        int current =
                jdbc.sql(
                                "SELECT current_revision_number FROM projects WHERE id=:id AND owner_id=:owner FOR UPDATE")
                        .param("id", id)
                        .param("owner", owner)
                        .query(Integer.class)
                        .optional()
                        .orElseThrow(() -> new ProjectFailure(404, "PROJECT_NOT_FOUND"));
        if (revision == null || revision < 1) {
            throw new ProjectFailure(400, "PROJECT_REVISION_REQUIRED");
        }
        if (revision != current) {
            throw new ProjectFailure(409, "STALE_PROJECT_REVISION");
        }
    }

    private void advanceRevision(UUID id) {
        jdbc.sql(
                        "UPDATE projects SET current_revision_number=current_revision_number+1,updated_at=now() WHERE id=:id")
                .param("id", id)
                .update();
    }
}
