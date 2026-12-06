package com.imjanghyeog.knowledgeos;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.DriverManager;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@Testcontainers
class PublicProjectMigrationTests {

    @Container
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.4-alpine");

    @Test
    void upgradesV12_2WithoutPublishingExistingProjects() throws Exception {
        Flyway.configure()
                .dataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword())
                .target("12.2")
                .load()
                .migrate();
        try (var connection =
                        DriverManager.getConnection(
                                POSTGRES.getJdbcUrl(),
                                POSTGRES.getUsername(),
                                POSTGRES.getPassword());
                var statement = connection.createStatement()) {
            statement.executeUpdate(
                    """
                INSERT INTO projects(id,owner_id,name,slug,summary,role_description,visibility,archived,current_revision_number,created_at,updated_at)
                VALUES('00000000-0000-0000-0000-000000000001','123456','Synthetic','retained','Private intent','Role','PRIVATE',false,1,now(),now())
                """);
            String before;
            try (var rows = statement.executeQuery("SELECT row_to_json(s)::text FROM projects s")) {
                rows.next();
                before = rows.getString(1);
            }
            Flyway upgrade =
                    Flyway.configure()
                            .dataSource(
                                    POSTGRES.getJdbcUrl(),
                                    POSTGRES.getUsername(),
                                    POSTGRES.getPassword())
                            .target("12.3")
                            .load();
            assertThat(upgrade.migrate().migrationsExecuted).isGreaterThanOrEqualTo(1);
            upgrade.validate();
            try (var rows = statement.executeQuery("SELECT row_to_json(s)::text FROM projects s")) {
                rows.next();
                assertThat(rows.getString(1)).isEqualTo(before);
            }
            for (String table :
                    new String[] {
                        "published_projects",
                        "published_project_sources",
                        "published_project_claims",
                        "published_project_evidence",
                    }) {
                try (var rows = statement.executeQuery("SELECT count(*) FROM " + table)) {
                    rows.next();
                    assertThat(rows.getInt(1)).isZero();
                }
            }
        }
    }
}
