package com.imjanghyeog.knowledgeos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.sql.DriverManager;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.FlywayException;
import org.junit.jupiter.api.Test;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@Testcontainers
class ArticleLinksMigrationTests {

    @Container
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.4-alpine");

    @Test
    void refusesAnUnpublishedLinkDifferenceBeforeSwitchingReaders() throws Exception {
        migration("24").migrate();
        Flyway upgrade = migration("25");
        try (var connection =
                        DriverManager.getConnection(
                                POSTGRES.getJdbcUrl(),
                                POSTGRES.getUsername(),
                                POSTGRES.getPassword());
                var statement = connection.createStatement()) {
            statement.executeUpdate(
                    """
                    INSERT INTO documents(id,owner_provider_id,document_type,title,slug,content_markdown,
                        lifecycle_status,visibility,knowledge_maturity,current_revision_number,
                        published_revision_number,created_at,updated_at,published_at,article_section)
                    VALUES('00000000-0000-0000-0000-000000000001','123456','KNOWLEDGE','Legacy article',
                        'legacy-article','Body','PUBLISHED','PUBLIC','SEED',2,2,now(),now(),now(),'JOURNAL')
                    """);
            statement.executeUpdate(
                    "INSERT INTO tags(normalized_name,display_name) VALUES('private-link','private-link')");
            statement.executeUpdate(
                    "INSERT INTO document_tags VALUES('00000000-0000-0000-0000-000000000001','private-link')");
            assertThatThrownBy(upgrade::migrate)
                    .isInstanceOf(FlywayException.class)
                    .hasMessageContaining("public article links require reconciliation");
            assertThat(upgrade.info().current().getVersion().getVersion()).isEqualTo("24");
            statement.executeUpdate(
                    "DELETE FROM document_tags WHERE normalized_name='private-link'");
            assertThat(upgrade.migrate().migrationsExecuted).isEqualTo(1);
            upgrade.validate();
        }
    }

    private static Flyway migration(String target) {
        return Flyway.configure()
                .dataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword())
                .target(target)
                .load();
    }
}
