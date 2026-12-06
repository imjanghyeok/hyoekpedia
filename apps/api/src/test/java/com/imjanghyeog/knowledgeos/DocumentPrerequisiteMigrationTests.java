package com.imjanghyeog.knowledgeos;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.DriverManager;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@Testcontainers
class DocumentPrerequisiteMigrationTests {
    @Container
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.4-alpine");

    @Test
    void upgradesV9ApprovalSchemaPreservingV8RelatedLinksAndPublishedContent() throws Exception {
        Flyway.configure()
                .dataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword())
                .target("9.1")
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
                    INSERT INTO documents(id,owner_provider_id,document_type,title,slug,content_markdown,
                      lifecycle_status,visibility,knowledge_maturity,current_revision_number,published_revision_number,
                      created_at,updated_at,published_at)
                    VALUES('00000000-0000-0000-0000-000000000001','123456','KNOWLEDGE','Retained','retained','Original',
                      'PUBLISHED','PUBLIC','SEED',3,3,now(),now(),now())
                    """);
            statement.executeUpdate(
                    """
                    INSERT INTO published_document_snapshots(document_id,title,slug,content_markdown,visibility,
                      knowledge_maturity,published_revision_number,published_at,updated_at)
                    SELECT id,title,slug,content_markdown,visibility,knowledge_maturity,3,published_at,updated_at FROM documents
                    """);
            statement.executeUpdate(
                    """
                    INSERT INTO documents(id,owner_provider_id,document_type,title,slug,content_markdown,
                      lifecycle_status,visibility,knowledge_maturity,current_revision_number,published_revision_number,
                      created_at,updated_at,published_at)
                    VALUES('00000000-0000-0000-0000-000000000002','123456','KNOWLEDGE','Second','second','Original2',
                      'PUBLISHED','PUBLIC','SEED',3,3,now(),now(),now())
                    """);
            for (String relation :
                    new String[] {"document_relations", "published_document_relations"}) {
                statement.executeUpdate(
                        "INSERT INTO "
                                + relation
                                + " VALUES('00000000-0000-0000-0000-000000000001',"
                                + "'00000000-0000-0000-0000-000000000002',0)");
            }
            String before;
            try (var rows =
                    statement.executeQuery(
                            "SELECT row_to_json(s)::text FROM published_document_snapshots s")) {
                rows.next();
                before = rows.getString(1);
            }
            Flyway upgrade =
                    Flyway.configure()
                            .dataSource(
                                    POSTGRES.getJdbcUrl(),
                                    POSTGRES.getUsername(),
                                    POSTGRES.getPassword())
                            .target("10")
                            .load();
            assertThat(upgrade.migrate().migrationsExecuted).isEqualTo(1);
            upgrade.validate();
            try (var rows =
                    statement.executeQuery(
                            "SELECT row_to_json(s)::text FROM published_document_snapshots s")) {
                rows.next();
                assertThat(rows.getString(1)).isEqualTo(before);
            }
            for (String relation :
                    new String[] {"document_relations", "published_document_relations"}) {
                try (var rows =
                        statement.executeQuery(
                                "SELECT source_document_id,target_document_id,position FROM "
                                        + relation)) {
                    rows.next();
                    assertThat(rows.getString(1)).isEqualTo("00000000-0000-0000-0000-000000000001");
                    assertThat(rows.getString(2)).isEqualTo("00000000-0000-0000-0000-000000000002");
                    assertThat(rows.getInt(3)).isZero();
                    assertThat(rows.next()).isFalse();
                }
            }
            for (String table :
                    new String[] {"document_prerequisites", "published_document_prerequisites"}) {
                try (var rows = statement.executeQuery("SELECT count(*) FROM " + table)) {
                    rows.next();
                    assertThat(rows.getInt(1)).isZero();
                }
            }
        }
    }
}
