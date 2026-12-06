package com.imjanghyeog.knowledgeos.article.application;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.UUID;

/** Immutable external discussion mapping contract; eligibility is enforced before calling this function. */
final class KnowledgeCommentIdentity {
    private static final String NAMESPACE = "knowledge-os:knowledge-comments:v1:";

    private KnowledgeCommentIdentity() {}

    static String term(UUID documentId) {
        try {
            byte[] digest =
                    MessageDigest.getInstance("SHA-256")
                            .digest((NAMESPACE + documentId).getBytes(StandardCharsets.UTF_8));
            return "knowledge-" + HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("Required SHA-256 algorithm unavailable", exception);
        }
    }
}
