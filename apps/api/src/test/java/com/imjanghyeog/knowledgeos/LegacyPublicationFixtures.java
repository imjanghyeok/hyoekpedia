package com.imjanghyeog.knowledgeos;

import org.springframework.jdbc.core.simple.JdbcClient;

final class LegacyPublicationFixtures {
    private LegacyPublicationFixtures() {}

    static void markDocumentUnlisted(JdbcClient jdbc, String id) {
        jdbc.sql("UPDATE documents SET visibility='UNLISTED' WHERE id=CAST(:id AS uuid)")
                .param("id", id)
                .update();
        jdbc.sql(
                        "UPDATE published_document_snapshots SET visibility='UNLISTED' WHERE document_id=CAST(:id AS uuid)")
                .param("id", id)
                .update();
    }
}
