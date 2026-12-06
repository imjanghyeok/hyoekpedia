package com.imjanghyeog.knowledgeos;

import static org.assertj.core.api.Assertions.assertThat;
import java.sql.DriverManager;
import java.sql.Statement;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@Testcontainers
class ArticleSectionMigrationTests {
    @Container
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.4-alpine");

    @Test
    void v15BackfillsOnlySectionsAndPreservesEveryExistingColumnAndRow() throws Exception {
        var config =
                Flyway.configure()
                        .dataSource(
                                POSTGRES.getJdbcUrl(),
                                POSTGRES.getUsername(),
                                POSTGRES.getPassword());
        config.target("14").load().migrate();
        try (var connection =
                        DriverManager.getConnection(
                                POSTGRES.getJdbcUrl(),
                                POSTGRES.getUsername(),
                                POSTGRES.getPassword());
                var sql = connection.createStatement()) {
            sql.executeUpdate(
                    """
                INSERT INTO documents(id,owner_provider_id,document_type,title,slug,summary,content_markdown,
                    lifecycle_status,visibility,knowledge_maturity,current_revision_number,published_revision_number,created_at,updated_at,published_at)
                VALUES ('00000000-0000-0000-0000-000000000001','123456','KNOWLEDGE','Original','original','Summary','## Body','PUBLISHED','PUBLIC','SEED',3,3,now(),now(),now()),
                ('00000000-0000-0000-0000-000000000002','123456','NOTE','Private note',NULL,NULL,'Private body','DRAFT','PRIVATE',NULL,1,NULL,now(),now(),NULL)
                """);
            sql.executeUpdate(
                    """
                INSERT INTO document_revisions(id,document_id,revision_number,title,summary,content_markdown,lifecycle_snapshot,visibility_snapshot,knowledge_maturity_snapshot,created_by,created_at)
                SELECT gen_random_uuid(),id,n,title,summary,content_markdown,lifecycle_status,visibility,knowledge_maturity,owner_provider_id,created_at
                FROM documents CROSS JOIN generate_series(1,3) n
                """);
            sql.executeUpdate(
                    """
                INSERT INTO published_document_snapshots(document_id,title,slug,summary,content_markdown,visibility,knowledge_maturity,published_revision_number,published_at,updated_at)
                SELECT id,title,slug,summary,content_markdown,visibility,knowledge_maturity,3,published_at,updated_at FROM documents WHERE document_type='KNOWLEDGE'
                """);
            String before = fingerprint(sql);
            var upgrade =
                    Flyway.configure()
                            .dataSource(
                                    POSTGRES.getJdbcUrl(),
                                    POSTGRES.getUsername(),
                                    POSTGRES.getPassword())
                            .target("15")
                            .load();
            assertThat(upgrade.migrate().migrationsExecuted).isEqualTo(1);
            upgrade.validate();
            assertThat(fingerprint(sql)).isEqualTo(before);
            try (var rows =
                    sql.executeQuery(
                            "SELECT article_section FROM documents WHERE document_type='NOTE'")) {
                rows.next();
                assertThat(rows.getString(1)).isNull();
            }
            for (String query :
                    new String[] {
                        "SELECT count(*) FROM documents WHERE article_section='JOURNAL'",
                        "SELECT count(*) FROM published_document_snapshots WHERE article_section='JOURNAL'",
                        "SELECT count(*) FROM document_revisions WHERE article_section_snapshot='JOURNAL'"
                    }) {
                try (var rows = sql.executeQuery(query)) {
                    rows.next();
                    assertThat(rows.getInt(1)).isEqualTo(query.contains("revisions") ? 3 : 1);
                }
            }
            try (var rows =
                    sql.executeQuery(
                            "SELECT count(*) FROM documents WHERE article_section='DICTIONARY'")) {
                rows.next();
                assertThat(rows.getInt(1)).isZero();
            }
        }
    }

    private String fingerprint(Statement sql) throws Exception {
        var result = new StringBuilder();
        for (String table :
                new String[] {"documents", "document_revisions", "published_document_snapshots"}) {
            try (var rows =
                    sql.executeQuery(
                            "SELECT (to_jsonb(t)-'article_section'-'article_section_snapshot')::text FROM "
                                    + table
                                    + " t ORDER BY 1")) {
                while (rows.next()) result.append(rows.getString(1)).append('\n');
            }
        }
        return result.toString();
    }
}
