package com.imjanghyeog.knowledgeos.article.application;

import static com.imjanghyeog.knowledgeos.article.application.AssetException.Code.ASSET_IN_USE;
import static com.imjanghyeog.knowledgeos.article.application.AssetException.Code.ASSET_LIMIT_EXCEEDED;
import static com.imjanghyeog.knowledgeos.article.application.AssetException.Code.ASSET_NOT_FOUND;
import static com.imjanghyeog.knowledgeos.article.application.AssetException.Code.ASSET_REFERENCE_INVALID;

import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class DocumentAssetService {
    private final JdbcClient jdbc;

    public DocumentAssetService(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** All image mutations lock their source first; publication and working saves use the same order. */
    public void lockSource(UUID documentId, String actorId) {
        if (jdbc.sql(
                        "SELECT id FROM documents WHERE id=:id AND owner_provider_id=:actor FOR UPDATE")
                .param("id", documentId)
                .param("actor", actorId)
                .query(UUID.class)
                .optional()
                .isEmpty()) {
            throw new AssetException(ASSET_NOT_FOUND);
        }
    }

    @Transactional
    public AssetMetadata upload(
            UUID documentId, String actorId, byte[] input, String type, String filename) {
        ImageNormalizer.NormalizedImage image = ImageNormalizer.normalize(input, type, filename);
        lockSource(documentId, actorId);
        int count =
                jdbc.sql("SELECT count(*) FROM document_assets WHERE document_id=:id")
                        .param("id", documentId)
                        .query(Integer.class)
                        .single();
        if (count >= 50) {
            throw new AssetException(ASSET_LIMIT_EXCEEDED);
        }
        UUID id = UUID.randomUUID();
        jdbc.sql(
                        """
                INSERT INTO document_assets (id,document_id,content_type,image_bytes,width,height)
                VALUES (:id,:document,:type,:bytes,:width,:height)
                """)
                .param("id", id)
                .param("document", documentId)
                .param("type", image.contentType())
                .param("bytes", image.bytes())
                .param("width", image.width())
                .param("height", image.height())
                .update();
        return metadata(
                id,
                documentId,
                image.contentType(),
                image.bytes().length,
                image.width(),
                image.height());
    }

    @Transactional(readOnly = true)
    public List<AssetMetadata> list(UUID documentId, String actorId) {
        if (!jdbc.sql(
                        "SELECT EXISTS(SELECT 1 FROM documents WHERE id=:id AND owner_provider_id=:actor)")
                .param("id", documentId)
                .param("actor", actorId)
                .query(Boolean.class)
                .single()) {
            throw new AssetException(ASSET_NOT_FOUND);
        }
        return jdbc.sql(
                        """
                SELECT id,content_type,octet_length(image_bytes) AS byte_size,width,height FROM document_assets
                WHERE document_id=:document ORDER BY created_at,id
                """)
                .param("document", documentId)
                .query(
                        (row, index) ->
                                metadata(
                                        row.getObject("id", UUID.class),
                                        documentId,
                                        row.getString("content_type"),
                                        row.getInt("byte_size"),
                                        row.getInt("width"),
                                        row.getInt("height")))
                .list();
    }

    @Transactional(readOnly = true)
    public AssetBytes readOwner(UUID id, String actorId) {
        return jdbc.sql(
                        """
                SELECT a.image_bytes,a.content_type FROM document_assets a JOIN documents d ON d.id=a.document_id
                WHERE a.id=:id AND d.owner_provider_id=:actor
                """)
                .param("id", id)
                .param("actor", actorId)
                .query((row, index) -> new AssetBytes(row.getBytes(1), row.getString(2)))
                .optional()
                .orElseThrow(() -> new AssetException(ASSET_NOT_FOUND));
    }

    @Transactional(readOnly = true)
    public AssetBytes readPublic(UUID id) {
        return jdbc.sql(
                        """
                SELECT a.image_bytes,a.content_type FROM document_assets a
                JOIN document_asset_references r ON r.asset_id=a.id AND r.document_id=a.document_id
                JOIN public_articles s ON s.document_id=r.document_id
                WHERE a.id=:id
                """)
                .param("id", id)
                .query((row, index) -> new AssetBytes(row.getBytes(1), row.getString(2)))
                .optional()
                .orElseThrow(() -> new AssetException(ASSET_NOT_FOUND));
    }

    @Transactional
    public void delete(UUID assetId, String actorId) {
        UUID documentId =
                jdbc.sql("SELECT document_id FROM document_assets WHERE id=:id")
                        .param("id", assetId)
                        .query(UUID.class)
                        .optional()
                        .orElseThrow(() -> new AssetException(ASSET_NOT_FOUND));
        lockSource(documentId, actorId);
        boolean referenced =
                jdbc.sql(
                                """
                SELECT EXISTS(SELECT 1 FROM document_asset_references WHERE asset_id=:id)
                """)
                        .param("id", assetId)
                        .query(Boolean.class)
                        .single();
        if (referenced) {
            throw new AssetException(ASSET_IN_USE);
        }
        if (jdbc.sql("DELETE FROM document_assets WHERE id=:id").param("id", assetId).update()
                == 0) {
            throw new AssetException(ASSET_NOT_FOUND);
        }
    }

    public void syncReferences(UUID documentId, String actorId, String markdown) {
        lockSource(documentId, actorId);
        replaceReferences(documentId, markdown);
    }

    private void replaceReferences(UUID documentId, String markdown) {
        Set<UUID> references = ManagedImageReferences.extract(markdown);
        for (UUID id : references) {
            if (!jdbc.sql(
                            "SELECT EXISTS(SELECT 1 FROM document_assets WHERE id=:id AND document_id=:document)")
                    .param("id", id)
                    .param("document", documentId)
                    .query(Boolean.class)
                    .single()) {
                throw new AssetException(ASSET_REFERENCE_INVALID);
            }
        }
        jdbc.sql("DELETE FROM document_asset_references WHERE document_id=:document")
                .param("document", documentId)
                .update();
        for (UUID id : references) {
            jdbc.sql(
                            "INSERT INTO document_asset_references (document_id,asset_id) VALUES (:document,:id)")
                    .param("document", documentId)
                    .param("id", id)
                    .update();
        }
    }

    private static AssetMetadata metadata(
            UUID id, UUID documentId, String type, int size, int width, int height) {
        return new AssetMetadata(
                id,
                documentId,
                type,
                size,
                width,
                height,
                "![image](asset:" + id + ")",
                "/api/workspace/assets/" + id);
    }

    public record AssetMetadata(
            UUID id,
            UUID documentId,
            String contentType,
            int byteSize,
            int width,
            int height,
            String markdown,
            String previewUrl) {}

    public record AssetBytes(byte[] bytes, String contentType) {}
}
