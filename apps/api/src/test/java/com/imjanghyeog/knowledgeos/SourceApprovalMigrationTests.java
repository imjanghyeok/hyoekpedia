package com.imjanghyeog.knowledgeos;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.DriverManager;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@Testcontainers
class SourceApprovalMigrationTests {
    @Container
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.4-alpine");

    @Test
    void v9PrivateSourcesNeverBecomeApprovedDuringUpgrade() throws Exception {
        Flyway.configure()
                .dataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword())
                .target("9")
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
                    INSERT INTO sources(id,owner_provider_id,source_type,title,external_id,captured_at,current_revision_number,updated_at)
                    VALUES('00000000-0000-0000-0000-000000000091','123456','BOOK','Private retained','isbn:fixture',now(),1,now())
                    """);
            Flyway upgrade =
                    Flyway.configure()
                            .dataSource(
                                    POSTGRES.getJdbcUrl(),
                                    POSTGRES.getUsername(),
                                    POSTGRES.getPassword())
                            .target("9.1")
                            .load();
            assertThat(upgrade.migrate().migrationsExecuted).isEqualTo(1);
            upgrade.validate();
            try (var rows =
                    statement.executeQuery(
                            "SELECT title,content_classification,current_revision_number,active_approval_id FROM sources")) {
                rows.next();
                assertThat(rows.getString(1)).isEqualTo("Private retained");
                assertThat(rows.getString(2)).isEqualTo("PRIVATE");
                assertThat(rows.getInt(3)).isEqualTo(1);
                assertThat(rows.getObject(4)).isNull();
            }
            try (var rows = statement.executeQuery("SELECT count(*) FROM source_approvals")) {
                rows.next();
                assertThat(rows.getInt(1)).isZero();
            }
        }
    }
}
