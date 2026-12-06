package com.imjanghyeog.knowledgeos.article.application;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.UUID;

import org.junit.jupiter.api.Test;

class KnowledgeCommentIdentityTests {
    @Test
    void namespaceAndEncodingRemainCompatibleWithExistingDiscussions() {
        UUID id = UUID.fromString("01234567-89ab-cdef-0123-456789abcdef");
        assertThat(KnowledgeCommentIdentity.term(id))
                .isEqualTo(
                        "knowledge-5fb04947cc81f43b541f16368c5389e1c8f0c4e42e8902baddc0a9ae140528e5");
        assertThat(KnowledgeCommentIdentity.term(id))
                .isNotEqualTo(
                        KnowledgeCommentIdentity.term(
                                UUID.fromString("01234567-89ab-cdef-0123-456789abcdee")))
                .doesNotContain(id.toString());
    }
}
