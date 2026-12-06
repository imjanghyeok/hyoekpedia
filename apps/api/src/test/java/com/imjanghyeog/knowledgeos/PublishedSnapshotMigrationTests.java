package com.imjanghyeog.knowledgeos;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@Testcontainers
class PublishedSnapshotMigrationTests {
    @Container
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.4-alpine");

    @Test
    void upgradesV4DataWithoutPublishingPrivateDraftsOrLosingFirstPublicationEvidence()
            throws Exception {
        Flyway.configure()
                .dataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword())
                .target("4")
                .load()
                .migrate();
        try (Connection connection =
                        DriverManager.getConnection(
                                POSTGRES.getJdbcUrl(),
                                POSTGRES.getUsername(),
                                POSTGRES.getPassword());
                Statement statement = connection.createStatement()) {
            statement.executeUpdate(
                    """
                    INSERT INTO documents
                      (id,owner_provider_id,document_type,title,slug,content_markdown,lifecycle_status,visibility,
                       knowledge_maturity,current_revision_number,created_at,updated_at,published_at)
                    SELECT ('00000000-0000-0000-0000-00000000000' || n)::uuid,'123456','KNOWLEDGE',
                      'Legacy title ' || n,'legacy-' || n,'Legacy body ' || n,
                      CASE WHEN n < 4 THEN 'PUBLISHED' ELSE 'DRAFT' END,
                      CASE WHEN n=1 THEN 'PUBLIC' WHEN n=2 THEN 'UNLISTED' ELSE 'PRIVATE' END,
                      'SEED',5,'2026-01-01T00:00:00Z','2026-03-01T00:00:00Z',CASE WHEN n<4 THEN '2026-03-01T00:00:00Z'::timestamptz END
                    FROM generate_series(1,4) n
                    """);
            statement.executeUpdate(
                    """
                    INSERT INTO document_revisions
                      (id,document_id,revision_number,title,content_markdown,lifecycle_snapshot,
                       visibility_snapshot,knowledge_maturity_snapshot,created_by,created_at)
                    SELECT ('10000000-0000-0000-0000-00000000000' || n)::uuid,
                      ('00000000-0000-0000-0000-00000000000' || n)::uuid,3,'Earlier publication','Earlier body',
                      'PUBLISHED','PUBLIC','SEED','123456','2026-02-01T00:00:00Z' FROM generate_series(1,4) n
                    """);
        }
        Flyway flyway =
                Flyway.configure()
                        .dataSource(
                                POSTGRES.getJdbcUrl(),
                                POSTGRES.getUsername(),
                                POSTGRES.getPassword())
                        .target("5")
                        .load();
        assertThat(flyway.migrate().migrationsExecuted).isEqualTo(1);
        flyway.validate();
        try (Connection connection =
                        DriverManager.getConnection(
                                POSTGRES.getJdbcUrl(),
                                POSTGRES.getUsername(),
                                POSTGRES.getPassword());
                Statement statement = connection.createStatement()) {
            try (ResultSet rows = statement.executeQuery("SELECT count(*) FROM documents")) {
                rows.next();
                assertThat(rows.getInt(1)).isEqualTo(4);
            }
            try (ResultSet rows =
                    statement.executeQuery("SELECT count(*) FROM published_document_snapshots")) {
                rows.next();
                assertThat(rows.getInt(1)).isEqualTo(2);
            }
            try (ResultSet rows =
                    statement.executeQuery(
                            """
                    SELECT title, content_markdown, published_at, updated_at, published_revision_number
                    FROM published_document_snapshots WHERE slug='legacy-1'
                    """)) {
                rows.next();
                assertThat(rows.getString(1)).isEqualTo("Legacy title 1");
                assertThat(rows.getString(2)).isEqualTo("Legacy body 1");
                assertThat(rows.getTimestamp(3).toInstant().toString())
                        .isEqualTo("2026-02-01T00:00:00Z");
                assertThat(rows.getTimestamp(4).toInstant().toString())
                        .isEqualTo("2026-03-01T00:00:00Z");
                assertThat(rows.getInt(5)).isEqualTo(5);
            }
            try (ResultSet rows =
                    statement.executeQuery(
                            """
                    SELECT lifecycle_status,visibility,published_at FROM documents WHERE slug='legacy-4'
                    """)) {
                rows.next();
                assertThat(rows.getString(1)).isEqualTo("DRAFT");
                assertThat(rows.getString(2)).isEqualTo("PRIVATE");
                assertThat(rows.getTimestamp(3).toInstant().toString())
                        .isEqualTo("2026-02-01T00:00:00Z");
            }
        }
        Flyway assets =
                Flyway.configure()
                        .dataSource(
                                POSTGRES.getJdbcUrl(),
                                POSTGRES.getUsername(),
                                POSTGRES.getPassword())
                        .target("6")
                        .load();
        assertThat(assets.migrate().migrationsExecuted).isEqualTo(1);
        assets.validate();
        try (Connection connection =
                        DriverManager.getConnection(
                                POSTGRES.getJdbcUrl(),
                                POSTGRES.getUsername(),
                                POSTGRES.getPassword());
                Statement statement = connection.createStatement();
                ResultSet rows =
                        statement.executeQuery(
                                "SELECT (SELECT count(*) FROM documents), "
                                        + "(SELECT count(*) FROM published_document_snapshots), (SELECT count(*) FROM document_assets)")) {
            rows.next();
            assertThat(rows.getInt(1)).isEqualTo(4);
            assertThat(rows.getInt(2)).isEqualTo(2);
            assertThat(rows.getInt(3)).isZero();
        }
    }
}
