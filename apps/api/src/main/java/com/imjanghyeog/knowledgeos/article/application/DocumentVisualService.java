package com.imjanghyeog.knowledgeos.article.application;

import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import com.imjanghyeog.knowledgeos.visual.VisualOutputSummary;
import com.imjanghyeog.knowledgeos.visual.VisualOutputs;

import com.imjanghyeog.knowledgeos.article.persistence.RelatedDocumentCommandRepository;
import com.imjanghyeog.knowledgeos.article.domain.DocumentAggregate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class DocumentVisualService {
    private final JdbcClient jdbc;
    private final RelatedDocumentCommandRepository documents;
    private final VisualOutputs outputs;

    public DocumentVisualService(
            JdbcClient jdbc, RelatedDocumentCommandRepository documents, VisualOutputs outputs) {
        this.jdbc = jdbc;
        this.documents = documents;
        this.outputs = outputs;
    }

    @Transactional(readOnly = true)
    public Links get(String owner, UUID id) {
        var document =
                documents
                        .findByIdAndOwnerProviderId(id, owner)
                        .orElseThrow(
                                () ->
                                        new ContentException(
                                                ContentErrorCode.DOCUMENT_NOT_FOUND,
                                                "Document was not found"))
                        .toAggregate();
        return new Links(document, snapshots(id));
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public boolean saveArticleVisuals(String owner, UUID id, List<UUID> ids) {
        if (ids == null
                || ids.size() > 10
                || ids.stream().anyMatch(java.util.Objects::isNull)
                || new HashSet<>(ids).size() != ids.size()) {
            throw new ContentException(
                    ContentErrorCode.DOCUMENT_VALIDATION_FAILED,
                    "Select distinct saved visuals you own");
        }
        for (UUID snapshot : ids) {
            if (!outputs.canAttach(owner, snapshot)) {
                throw new ContentException(
                        ContentErrorCode.DOCUMENT_VALIDATION_FAILED,
                        "Select distinct saved visuals you own");
            }
        }
        if (snapshotIds(id).equals(ids)) {
            return false;
        }
        jdbc.sql("DELETE FROM document_visuals WHERE document_id=:id").param("id", id).update();
        for (int i = 0; i < ids.size(); i++) {
            jdbc.sql(
                            "INSERT INTO document_visuals(document_id,snapshot_id,position) VALUES(:id,:snapshot,:position)")
                    .param("id", id)
                    .param("snapshot", ids.get(i))
                    .param("position", i)
                    .update();
        }
        return true;
    }

    private List<UUID> snapshotIds(UUID id) {
        return jdbc.sql(
                        "SELECT snapshot_id FROM document_visuals WHERE document_id=:id ORDER BY position")
                .param("id", id)
                .query(UUID.class)
                .list();
    }

    private List<VisualOutputSummary> snapshots(UUID id) {
        return snapshotIds(id).stream().map(outputs::get).toList();
    }

    public record Links(DocumentAggregate document, List<VisualOutputSummary> visuals) {}
}
