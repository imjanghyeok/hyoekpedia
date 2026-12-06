package com.imjanghyeog.knowledgeos.article.persistence;

import java.io.Serializable;
import java.util.Objects;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;

/** Read mapping for filtering the current article tags. */
@Entity
@Table(name = "document_tags")
@IdClass(ArticleTagRow.Key.class)
public class ArticleTagRow {
    @Id
    @Column(name = "document_id")
    private UUID documentId;

    @Id
    @Column(name = "normalized_name", length = 48)
    private String normalizedName;

    protected ArticleTagRow() {}

    public static class Key implements Serializable {
        private UUID documentId;
        private String normalizedName;

        public Key() {}

        @Override
        public boolean equals(Object other) {
            return other instanceof Key key
                    && Objects.equals(documentId, key.documentId)
                    && Objects.equals(normalizedName, key.normalizedName);
        }

        @Override
        public int hashCode() {
            return Objects.hash(documentId, normalizedName);
        }
    }
}
