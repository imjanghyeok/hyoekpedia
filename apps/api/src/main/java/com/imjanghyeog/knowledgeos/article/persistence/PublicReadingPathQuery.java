package com.imjanghyeog.knowledgeos.article.persistence;

import com.imjanghyeog.knowledgeos.article.application.ReadingPathFailure;

import com.imjanghyeog.knowledgeos.article.application.ReadingPathService;

import java.util.Arrays;
import java.util.List;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.imjanghyeog.knowledgeos.article.application.ReadingPathModels;
import com.imjanghyeog.knowledgeos.article.application.ReadingPathModels.Page;
import com.imjanghyeog.knowledgeos.article.application.ReadingPathModels.PublicPath;
import com.imjanghyeog.knowledgeos.article.application.ReadingPathModels.PublicStep;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class PublicReadingPathQuery {
    private final JdbcClient jdbc;
    private final ObjectMapper json = new ObjectMapper();
    private static final String PUBLIC_SLUG = "COALESCE(p.slug, 'series-' || p.id::text)";
    private static final String ELIGIBLE =
            """
        FROM reading_paths p
        WHERE NOT p.archived
        AND EXISTS (
          SELECT 1 FROM reading_path_steps st
          JOIN public_articles article ON article.document_id = st.document_id
          WHERE st.path_id = p.id)
        """;
    private static final String SELECT =
            "SELECT "
                    + PUBLIC_SLUG
                    + """
         AS slug, p.title, p.introduction, p.audience,
         COALESCE(p.published_at, p.created_at) AS published_at, p.updated_at,
         (SELECT jsonb_agg(to_jsonb(public_step) ORDER BY public_step.position)
          FROM (
            SELECT row_number() OVER (ORDER BY st.position) AS position,
              article.title, article.slug, article.summary
            FROM reading_path_steps st
            JOIN public_articles article ON article.document_id = st.document_id
            WHERE st.path_id = p.id
          ) public_step) AS steps
        """;

    public PublicReadingPathQuery(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public Page<PublicPath> list(int page, int size) {
        ReadingPathService.requirePage(page, size);
        long count = jdbc.sql("SELECT count(*) " + ELIGIBLE).query(Long.class).single();
        List<PublicPath> paths =
                query(
                                SELECT
                                        + ELIGIBLE
                                        + " ORDER BY COALESCE(p.published_at, p.created_at) DESC, slug LIMIT :size OFFSET :offset")
                        .param("size", size)
                        .param("offset", (long) page * size)
                        .query(this::map)
                        .list();
        return ReadingPathModels.page(paths, page, size, count);
    }

    public PublicPath get(String slug) {
        return query(SELECT + ELIGIBLE + " AND " + PUBLIC_SLUG + "=:slug")
                .param("slug", slug)
                .query(this::map)
                .optional()
                .orElseThrow(() -> new ReadingPathFailure(404, "PUBLIC_READING_PATH_NOT_FOUND"));
    }

    public List<PublicPath> forDocument(String slug) {
        // Eligibility is checked in SQL before returning any path or hidden membership/count.
        boolean exists =
                jdbc.sql("SELECT EXISTS(SELECT 1 FROM public_articles WHERE slug=:slug)")
                        .param("slug", slug)
                        .query(Boolean.class)
                        .single();
        if (!exists) throw new ReadingPathFailure(404, "PUBLIC_DOCUMENT_NOT_FOUND");
        return query(
                        SELECT
                                + ELIGIBLE
                                + """
             AND EXISTS(SELECT 1 FROM reading_path_steps st
               JOIN public_articles article ON article.document_id=st.document_id
               WHERE st.path_id=p.id AND article.slug=:slug) ORDER BY p.title,slug
            """)
                .param("slug", slug)
                .query(this::map)
                .list();
    }

    private JdbcClient.StatementSpec query(String sql) {
        return jdbc.sql(sql);
    }

    private PublicPath map(java.sql.ResultSet rs, int row) throws java.sql.SQLException {
        try {
            return new PublicPath(
                    rs.getString("slug"),
                    rs.getString("title"),
                    rs.getString("introduction"),
                    rs.getString("audience"),
                    Arrays.asList(json.readValue(rs.getString("steps"), PublicStep[].class)),
                    rs.getTimestamp("published_at").toInstant(),
                    rs.getTimestamp("updated_at").toInstant());
        } catch (com.fasterxml.jackson.core.JsonProcessingException ex) {
            throw new IllegalStateException("Invalid persisted reading path projection", ex);
        }
    }
}
