package com.imjanghyeog.knowledgeos;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.DriverManager;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@Testcontainers
class ArticleHistoryMigrationTests {

    @Container
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.4-alpine");

    @Test
    void retiredReviewDraftsAndTheirStoredHistoryArePreserved() throws Exception {
        migration("25").migrate();
        try (var connection =
                        DriverManager.getConnection(
                                POSTGRES.getJdbcUrl(),
                                POSTGRES.getUsername(),
                                POSTGRES.getPassword());
                var statement = connection.createStatement()) {
            statement.executeUpdate(
                    """
                    INSERT INTO documents(id,owner_provider_id,document_type,title,content_markdown,
                        lifecycle_status,visibility,knowledge_maturity,article_section,
                        current_revision_number,reviewed_revision_number,created_at,updated_at)
                    VALUES('00000000-0000-0000-0000-000000000001','123456','KNOWLEDGE','Review draft',
                        'Original review body','REVIEW','PRIVATE','SEED','JOURNAL',2,2,now(),now())
                    """);
            statement.executeUpdate(
                    """
                    INSERT INTO document_revisions(id,document_id,revision_number,title,content_markdown,
                        lifecycle_snapshot,visibility_snapshot,created_by,created_at)
                    VALUES('00000000-0000-0000-0000-000000000002',
                        '00000000-0000-0000-0000-000000000001',2,'Review draft',
                        'Original review body','REVIEW','PRIVATE','123456',now())
                    """);

            var upgrade = migration("27");
            assertThat(upgrade.migrate().migrationsExecuted).isEqualTo(2);
            upgrade.validate();
            try (var rows =
                    statement.executeQuery(
                            """
                            SELECT d.lifecycle_status,d.visibility,d.reviewed_revision_number,
                                r.lifecycle_snapshot,r.content_markdown,r.created_by
                            FROM documents d JOIN document_revisions r ON r.document_id=d.id
                            """)) {
                assertThat(rows.next()).isTrue();
                assertThat(rows.getString("lifecycle_status")).isEqualTo("DRAFT");
                assertThat(rows.getString("visibility")).isEqualTo("PRIVATE");
                assertThat(rows.getInt("reviewed_revision_number")).isEqualTo(2);
                assertThat(rows.getString("lifecycle_snapshot")).isEqualTo("REVIEW");
                assertThat(rows.getString("content_markdown")).isEqualTo("Original review body");
                assertThat(rows.getString("created_by")).isEqualTo("123456");
            }

            var cleanup = migration("28");
            assertThat(cleanup.migrate().migrationsExecuted).isEqualTo(1);
            cleanup.validate();
            try (var rows =
                    statement.executeQuery(
                            """
                            SELECT d.lifecycle_status, r.id, r.document_id, r.revision_number,
                                r.title, r.content_markdown
                            FROM documents d JOIN document_revisions r ON r.document_id=d.id
                            """)) {
                assertThat(rows.next()).isTrue();
                assertThat(rows.getString("lifecycle_status")).isEqualTo("DRAFT");
                assertThat(rows.getString("id")).isEqualTo("00000000-0000-0000-0000-000000000002");
                assertThat(rows.getString("document_id"))
                        .isEqualTo("00000000-0000-0000-0000-000000000001");
                assertThat(rows.getInt("revision_number")).isEqualTo(2);
                assertThat(rows.getString("title")).isEqualTo("Review draft");
                assertThat(rows.getString("content_markdown")).isEqualTo("Original review body");
            }
            try (var columns =
                    statement.executeQuery(
                            """
                            SELECT count(*) FROM information_schema.columns WHERE table_schema='public'
                            AND ((table_name='document_revisions' AND column_name IN
                                ('slug_snapshot','lifecycle_snapshot','visibility_snapshot',
                                 'knowledge_maturity_snapshot','article_section_snapshot','created_by'))
                                OR (table_name='reading_paths' AND column_name IN ('published_revision','published')))
                            """)) {
                assertThat(columns.next()).isTrue();
                assertThat(columns.getInt(1)).isZero();
            }
        }
    }

    private static Flyway migration(String target) {
        return Flyway.configure()
                .dataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword())
                .target(target)
                .load();
    }
}
