package com.imjanghyeog.knowledgeos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.sql.ResultSet;
import java.sql.Statement;

import com.imjanghyeog.knowledgeos.article.application.PublicationService;
import com.imjanghyeog.knowledgeos.article.application.PublicTopicService;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.hibernate.Session;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@Testcontainers
@ActiveProfiles("production")
@SpringBootTest(
        properties = {
            "DB_URL=jdbc:postgresql://invalid/overridden-by-service-connection",
            "DB_USERNAME=test",
            "DB_PASSWORD=test",
            "knowledge-os.identity.owner-id=123456",
            "knowledge-os.identity.application-base-url=https://knowledge.example.test",
            "knowledge-os.identity.owner-password-hash=$2a$12$a8XEjZMky1WnEzUMGIInSeed0fiiG8nDQRyKSJIukYtJNHmlSZMFS",
            "spring.datasource.hikari.maximum-pool-size=1",
            "spring.datasource.hikari.minimum-idle=1"
        })
class PublicSearchPlanIntegrationTests {
    @Container @ServiceConnection
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.4-alpine");

    @Autowired private PublicationService publication;
    @Autowired private PublicTopicService topics;
    @Autowired private PlatformTransactionManager transactionManager;
    @PersistenceContext private EntityManager entityManager;

    @Test
    void searchUsesCustomPlanAndCommitRestoresTheSamePooledConnection() {
        TransactionTemplate tx = readTransaction();
        String pid =
                tx.execute(
                        status -> {
                            assertThat(setting()).isEqualTo("auto");
                            publication.listPublic(0, 20, "not-found", null);
                            assertThat(setting()).isEqualTo("force_custom_plan");
                            return query("SELECT pg_backend_pid()");
                        });
        tx.executeWithoutResult(
                status -> {
                    assertThat(query("SELECT pg_backend_pid()")).isEqualTo(pid);
                    assertThat(setting()).isEqualTo("auto");
                });
    }

    @Test
    void unfilteredListsKeepDefaultPlanWhileTagOnlySearchUsesCustomPlan() {
        readTransaction()
                .executeWithoutResult(
                        status -> {
                            publication.listPublic(0, 20, null, null);
                            assertThat(setting()).isEqualTo("auto");
                            publication.listPublic(0, 20, " \t ", null);
                            assertThat(setting()).isEqualTo("auto");
                            publication.listPublic(0, 20, null, "backup");
                            assertThat(setting()).isEqualTo("force_custom_plan");
                        });
        readTransaction().executeWithoutResult(status -> assertThat(setting()).isEqualTo("auto"));
    }

    @Test
    void topicBrowsingKeepsDefaultPlanAndTopicSearchUsesTransactionLocalPlan() {
        readTransaction()
                .executeWithoutResult(
                        status -> {
                            topics.list("web-network", 0, 20, null, null);
                            assertThat(setting()).isEqualTo("auto");
                            topics.list("web-network", 0, 20, "not-found", null);
                            assertThat(setting()).isEqualTo("force_custom_plan");
                        });
        readTransaction().executeWithoutResult(status -> assertThat(setting()).isEqualTo("auto"));
    }

    @Test
    void databaseFailureRollsBackTheSettingBeforeTheConnectionIsReused() {
        String pid = readTransaction().execute(status -> query("SELECT pg_backend_pid()"));
        assertThatThrownBy(
                        () ->
                                readTransaction()
                                        .executeWithoutResult(
                                                status -> {
                                                    publication.listPublic(
                                                            0, 20, "not-found", null);
                                                    assertThat(setting())
                                                            .isEqualTo("force_custom_plan");
                                                    query("SELECT 1 / 0");
                                                }))
                .isInstanceOf(RuntimeException.class)
                .hasMessageContaining("division by zero");
        readTransaction()
                .executeWithoutResult(
                        status -> {
                            assertThat(query("SELECT pg_backend_pid()")).isEqualTo(pid);
                            assertThat(setting()).isEqualTo("auto");
                            publication.listPublic(0, 20, null, null);
                            assertThat(setting()).isEqualTo("auto");
                        });
    }

    private TransactionTemplate readTransaction() {
        TransactionTemplate tx = new TransactionTemplate(transactionManager);
        tx.setReadOnly(true);
        return tx;
    }

    private String setting() {
        return query("SHOW plan_cache_mode");
    }

    private String query(String sql) {
        return entityManager
                .unwrap(Session.class)
                .doReturningWork(
                        connection -> {
                            try (Statement statement = connection.createStatement();
                                    ResultSet result = statement.executeQuery(sql)) {
                                result.next();
                                return result.getString(1);
                            }
                        });
    }
}
