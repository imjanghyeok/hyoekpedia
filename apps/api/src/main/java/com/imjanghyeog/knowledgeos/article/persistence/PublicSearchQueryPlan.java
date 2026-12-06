package com.imjanghyeog.knowledgeos.article.persistence;

import java.sql.Statement;

import jakarta.persistence.EntityManager;
import org.hibernate.Session;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Repository
public class PublicSearchQueryPlan {
    private final EntityManager entityManager;

    public PublicSearchQueryPlan(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    /** The search queries use this same Hibernate connection; commit/rollback restores its prior setting. */
    @Transactional(propagation = Propagation.MANDATORY, readOnly = true)
    public void useCustomPlanForCurrentTransaction() {
        entityManager
                .unwrap(Session.class)
                .doWork(
                        connection -> {
                            try (Statement statement = connection.createStatement()) {
                                statement.execute("SET LOCAL plan_cache_mode = force_custom_plan");
                            }
                        });
    }
}
