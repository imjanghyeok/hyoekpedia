package com.imjanghyeog.knowledgeos.article.application;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

import com.imjanghyeog.knowledgeos.article.application.ReadingPathModels.Command;
import com.imjanghyeog.knowledgeos.article.application.ReadingPathModels.Edit;
import com.imjanghyeog.knowledgeos.article.application.ReadingPathModels.Page;
import com.imjanghyeog.knowledgeos.article.application.ReadingPathModels.Step;
import com.imjanghyeog.knowledgeos.article.application.ReadingPathModels.WorkspacePath;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class ReadingPathService {
    private final JdbcClient jdbc;

    public ReadingPathService(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public WorkspacePath create(String owner, Edit input) {
        validate(input);
        validateDocuments(owner, input.documentIds());
        UUID id = UUID.randomUUID();
        jdbc.sql(
                        """
            INSERT INTO reading_paths(id,owner_id,title,introduction,audience,revision,created_at,updated_at)
            VALUES(:id,:owner,:title,:intro,:audience,1,now(),now())
            """)
                .param("id", id)
                .param("owner", owner)
                .param("title", input.title().strip())
                .param("intro", input.introduction())
                .param("audience", input.audience())
                .update();
        replaceSteps(id, input.documentIds());
        return get(owner, id);
    }

    @Transactional(readOnly = true)
    public WorkspacePath get(String owner, UUID id) {
        return row(owner, id, false);
    }

    @Transactional(readOnly = true)
    public Page<WorkspacePath> list(String owner, int page, int size) {
        requirePage(page, size);
        long count =
                jdbc.sql("SELECT count(*) FROM reading_paths WHERE owner_id=:owner")
                        .param("owner", owner)
                        .query(Long.class)
                        .single();
        List<UUID> ids =
                jdbc.sql(
                                """
            SELECT id FROM reading_paths WHERE owner_id=:owner ORDER BY updated_at DESC,id
            LIMIT :size OFFSET :offset
            """)
                        .param("owner", owner)
                        .param("size", size)
                        .param("offset", (long) page * size)
                        .query(UUID.class)
                        .list();
        return ReadingPathModels.page(
                ids.stream().map(id -> get(owner, id)).toList(), page, size, count);
    }

    public WorkspacePath update(String owner, UUID id, Edit input) {
        validate(input);
        WorkspacePath old = row(owner, id, true);
        editable(old, input.expectedRevisionNumber());
        validateDocuments(owner, input.documentIds());
        if (old.title().equals(input.title().strip())
                && old.introduction().equals(input.introduction())
                && old.audience().equals(input.audience())
                && old.steps().stream().map(Step::id).toList().equals(input.documentIds())) {
            return old;
        }
        jdbc.sql(
                        """
            UPDATE reading_paths SET title=:title,introduction=:intro,audience=:audience,
                revision=revision+1,updated_at=now() WHERE id=:id
            """)
                .param("id", id)
                .param("title", input.title().strip())
                .param("intro", input.introduction())
                .param("audience", input.audience())
                .update();
        replaceSteps(id, input.documentIds());
        return get(owner, id);
    }

    public WorkspacePath archive(String owner, UUID id, Command input) {
        WorkspacePath path = row(owner, id, true);
        editable(path, input == null ? null : input.expectedRevisionNumber());
        jdbc.sql(
                        """
            UPDATE reading_paths SET archived=true,revision=revision+1,updated_at=now()
            WHERE id=:id
            """)
                .param("id", id)
                .update();
        return get(owner, id);
    }

    @Transactional(readOnly = true)
    public List<ArticleMembership> articleMemberships(String owner, UUID articleId) {
        return jdbc.sql(
                        """
            SELECT p.id,p.title FROM reading_paths p
            JOIN reading_path_steps s ON s.path_id=p.id
            WHERE p.owner_id=:owner AND NOT p.archived AND s.document_id=:id
            ORDER BY p.title,p.id
            """)
                .param("owner", owner)
                .param("id", articleId)
                .query(
                        (row, i) ->
                                new ArticleMembership(
                                        row.getObject("id", UUID.class), row.getString("title")))
                .list();
    }

    public record ArticleMembership(UUID id, String title) {}

    @Transactional(propagation = Propagation.MANDATORY)
    public boolean saveArticleMemberships(String owner, UUID articleId, List<UUID> selected) {
        if (selected.size() > 50
                || selected.stream().anyMatch(java.util.Objects::isNull)
                || new HashSet<>(selected).size() != selected.size()) {
            invalid();
        }
        String ids = selected.stream().map(UUID::toString).collect(Collectors.joining(","));
        List<UUID> paths =
                jdbc.sql(
                                """
                  SELECT p.id FROM reading_paths p
                  WHERE p.owner_id=:owner AND NOT p.archived
                    AND (p.id=ANY(CAST(string_to_array(:selected, ',') AS uuid[]))
                     OR EXISTS (SELECT 1 FROM reading_path_steps st WHERE st.path_id=p.id AND st.document_id=:article))
                  ORDER BY p.id FOR UPDATE OF p
                  """)
                        .param("owner", owner)
                        .param("selected", ids)
                        .param("article", articleId)
                        .query(UUID.class)
                        .list();
        if (!paths.containsAll(selected)) {
            invalid();
        }
        boolean changed = false;
        for (UUID pathId : paths) {
            List<UUID> steps =
                    jdbc.sql(
                                    "SELECT document_id FROM reading_path_steps WHERE path_id=:id ORDER BY position")
                            .param("id", pathId)
                            .query(UUID.class)
                            .list();
            boolean linked = steps.contains(articleId);
            boolean shouldLink = selected.contains(pathId);
            if (linked == shouldLink) {
                continue;
            }
            var next = new ArrayList<>(steps);
            if (shouldLink) {
                if (next.size() == 50) {
                    invalid();
                }
                next.add(articleId);
            } else {
                next.remove(articleId);
            }
            replaceSteps(pathId, next);
            jdbc.sql("UPDATE reading_paths SET revision=revision+1,updated_at=now() WHERE id=:id")
                    .param("id", pathId)
                    .update();
            changed = true;
        }
        return changed;
    }

    private WorkspacePath row(String owner, UUID id, boolean lock) {
        return jdbc.sql(
                        "SELECT * FROM reading_paths WHERE id=:id AND owner_id=:owner"
                                + (lock ? " FOR UPDATE" : ""))
                .param("id", id)
                .param("owner", owner)
                .query((rs, n) -> map(rs))
                .optional()
                .orElseThrow(() -> new ReadingPathFailure(404, "READING_PATH_NOT_FOUND"));
    }

    private WorkspacePath map(ResultSet rs) throws SQLException {
        UUID id = rs.getObject("id", UUID.class);
        List<Step> working = steps(id);
        boolean archived = rs.getBoolean("archived");
        List<Step> published =
                archived ? List.of() : working.stream().filter(Step::publicEligible).toList();
        boolean eligible = !published.isEmpty();
        int revision = rs.getInt("revision");
        String slug = rs.getString("slug");
        return new WorkspacePath(
                id,
                rs.getString("title"),
                rs.getString("introduction"),
                rs.getString("audience"),
                slug == null ? "series-" + id : slug,
                revision,
                eligible ? revision : null,
                eligible,
                archived,
                working,
                published,
                eligible,
                rs.getTimestamp("updated_at").toInstant());
    }

    private List<Step> steps(UUID id) {
        return jdbc.sql(
                        """
            SELECT d.id,d.title,d.slug,d.lifecycle_status,d.visibility,a.document_id IS NOT NULL AS eligible
            FROM reading_path_steps p JOIN documents d ON d.id=p.document_id
            LEFT JOIN public_articles a ON a.document_id=d.id
            WHERE p.path_id=:id ORDER BY p.position
            """)
                .param("id", id)
                .query(
                        (r, n) ->
                                new Step(
                                        r.getObject("id", UUID.class),
                                        r.getString("title"),
                                        r.getString("slug"),
                                        r.getString("lifecycle_status"),
                                        r.getString("visibility"),
                                        r.getBoolean("eligible")))
                .list();
    }

    private void validateDocuments(String owner, List<UUID> ids) {
        for (UUID id : ids) {
            if (jdbc.sql(
                                    "SELECT count(*) FROM documents WHERE id=:id AND owner_provider_id=:owner AND document_type='KNOWLEDGE'")
                            .param("id", id)
                            .param("owner", owner)
                            .query(Integer.class)
                            .single()
                    != 1) invalid();
        }
    }

    private void replaceSteps(UUID id, List<UUID> ids) {
        jdbc.sql("DELETE FROM reading_path_steps WHERE path_id=:id").param("id", id).update();
        for (int i = 0; i < ids.size(); i++) {
            jdbc.sql(
                            "INSERT INTO reading_path_steps(path_id,document_id,position) VALUES(:id,:document,:position)")
                    .param("id", id)
                    .param("document", ids.get(i))
                    .param("position", i)
                    .update();
        }
    }

    static void validate(Edit input) {
        if (input == null
                || input.title() == null
                || input.title().isBlank()
                || input.title().length() > 200
                || input.introduction() == null
                || input.introduction().length() > 2000
                || input.audience() == null
                || input.audience().length() > 1000
                || (input.title() + input.introduction() + input.audience()).indexOf(0) >= 0
                || input.documentIds() == null
                || input.documentIds().size() > 50
                || input.documentIds().stream().anyMatch(java.util.Objects::isNull)
                || new HashSet<>(input.documentIds()).size() != input.documentIds().size())
            invalid();
    }

    public static void requirePage(int page, int size) {
        if (page < 0 || size < 1 || size > 100) invalid();
    }

    private static void editable(WorkspacePath path, Integer expected) {
        if (expected == null || expected < 1) invalid();
        if (expected != path.currentRevisionNumber()) conflict("STALE_READING_PATH_REVISION");
        if (path.archived()) conflict("READING_PATH_ARCHIVED");
    }

    private static void invalid() {
        throw new ReadingPathFailure(400, "READING_PATH_VALIDATION_FAILED");
    }

    private static void conflict(String code) {
        throw new ReadingPathFailure(409, code);
    }
}
