package com.imjanghyeog.knowledgeos;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.DriverManager;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@Testcontainers
class VisualPublicationMigrationTests {
    @Container
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.4-alpine");

    @Test
    void privateVisualRevisionsRemainPrivateAndNoPublicationIsInventedDuringUpgrade()
            throws Exception {
        Flyway.configure()
                .dataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword())
                .target("12.1")
                .load()
                .migrate();
        try (var connection =
                        DriverManager.getConnection(
                                POSTGRES.getJdbcUrl(),
                                POSTGRES.getUsername(),
                                POSTGRES.getPassword());
                var sql = connection.createStatement()) {
            sql.executeUpdate(
                    """
                    INSERT INTO visual_explanation_projects(id,owner_provider_id,schema_version,project_json,current_revision_number,created_at,updated_at)
                    VALUES('00000000-0000-0000-0000-000000000013','123456',1,'{"schemaVersion":1,"privateSentinel":"keep original"}',1,now(),now())
                    """);
            sql.executeUpdate(
                    """
                    INSERT INTO visual_explanation_project_revisions(id,project_id,revision_number,schema_version,project_json,lifecycle_snapshot,visibility_snapshot,created_by,created_at)
                    VALUES('00000000-0000-0000-0000-000000000014','00000000-0000-0000-0000-000000000013',1,1,
                    '{"schemaVersion":1,"privateSentinel":"keep original"}','DRAFT','PRIVATE','123456',now())
                    """);
            var upgrade =
                    Flyway.configure()
                            .dataSource(
                                    POSTGRES.getJdbcUrl(),
                                    POSTGRES.getUsername(),
                                    POSTGRES.getPassword())
                            .target("13")
                            .load();
            assertThat(upgrade.migrate().migrationsExecuted).isGreaterThanOrEqualTo(1);
            upgrade.validate();
            try (var rows =
                    sql.executeQuery(
                            "SELECT visibility,lifecycle_status,project_json->>'privateSentinel' FROM visual_explanation_projects")) {
                rows.next();
                assertThat(rows.getString(1)).isEqualTo("PRIVATE");
                assertThat(rows.getString(2)).isEqualTo("DRAFT");
                assertThat(rows.getString(3)).isEqualTo("keep original");
            }
            for (String table :
                    java.util.List.of(
                            "visual_publication_reviews",
                            "visual_publications",
                            "published_visual_snapshots",
                            "document_visuals",
                            "published_document_visuals")) {
                try (var rows = sql.executeQuery("SELECT count(*) FROM " + table)) {
                    rows.next();
                    assertThat(rows.getInt(1)).isZero();
                }
            }
        }
    }
}
