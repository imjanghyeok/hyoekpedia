package com.imjanghyeog.knowledgeos.article.persistence;

import com.imjanghyeog.knowledgeos.article.domain.ArticleSection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.StringJoiner;

import com.imjanghyeog.knowledgeos.article.application.PublicTopicCatalogue.Definition;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class PublicTopicCountRepository {
    private final JdbcClient jdbc;

    public PublicTopicCountRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** One statement gives all counts the same database snapshot; only published tags are read. */
    public Map<String, Long> count(List<Definition> topics) {
        return count(topics, null);
    }

    public Map<String, Long> count(List<Definition> topics, ArticleSection section) {
        var rows = new StringJoiner(",");
        Map<String, Object> parameters = new HashMap<>();
        parameters.put("section", section == null ? "ALL" : section.name());
        int index = 0;
        for (Definition topic : topics) {
            for (String tag : topic.tags()) {
                rows.add("(:topic" + index + ", :tag" + index + ")");
                parameters.put("topic" + index, topic.slug());
                parameters.put("tag" + index, tag);
                index++;
            }
        }
        String sql =
                "WITH membership(topic, tag) AS (VALUES "
                        + rows
                        + """
                ), eligible AS (
                  SELECT s.document_id FROM public_articles s
                    WHERE (:section='ALL' OR s.article_section=:section)
                )
                SELECT m.topic, count(DISTINCT e.document_id) AS documents FROM eligible e
                JOIN document_tags pt ON pt.document_id=e.document_id
                JOIN membership m ON m.tag=pt.normalized_name GROUP BY m.topic
                UNION ALL SELECT '__all__', count(*) FROM eligible
                """;
        Map<String, Long> counts = new HashMap<>();
        jdbc.sql(sql)
                .params(parameters)
                .query((rs, row) -> Map.entry(rs.getString("topic"), rs.getLong("documents")))
                .list()
                .forEach(entry -> counts.put(entry.getKey(), entry.getValue()));
        return counts;
    }
}
