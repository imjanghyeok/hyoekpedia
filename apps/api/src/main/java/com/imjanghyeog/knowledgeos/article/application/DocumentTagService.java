package com.imjanghyeog.knowledgeos.article.application;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.article.persistence.DocumentEntity;
import com.imjanghyeog.knowledgeos.article.persistence.DocumentRevisionEntity;
import com.imjanghyeog.knowledgeos.article.persistence.DocumentTagRepository;
import com.imjanghyeog.knowledgeos.article.persistence.TagDocumentRepository;
import com.imjanghyeog.knowledgeos.article.domain.DocumentAggregate;
import com.imjanghyeog.knowledgeos.article.domain.TagName;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class DocumentTagService {
    public static final int MAX_TAGS = 10;
    private final TagDocumentRepository documents;
    private final DocumentTagRepository tags;

    public DocumentTagService(TagDocumentRepository documents, DocumentTagRepository tags) {
        this.documents = documents;
        this.tags = tags;
    }

    @Transactional(readOnly = true)
    public List<DocumentTag> ownerCatalogue(String actorId) {
        return tags.ownerCatalogue(actorId);
    }

    @Transactional(readOnly = true)
    public TaggedDocument get(String actorId, UUID id) {
        DocumentEntity entity =
                documents
                        .findByIdAndOwnerProviderId(id, actorId)
                        .orElseThrow(DocumentTagService::notFound);
        return new TaggedDocument(entity.toAggregate(), tags.working(id));
    }

    boolean saveArticleTags(UUID id, List<String> input) {
        List<TagName> desired = normalize(input);
        if (sameTags(tags.working(id), desired)) {
            return false;
        }
        tags.replaceWorking(id, desired);
        return true;
    }

    private static boolean sameTags(List<DocumentTag> previous, List<TagName> desired) {
        return previous.stream()
                .map(DocumentTag::normalizedName)
                .sorted()
                .toList()
                .equals(desired.stream().map(TagName::normalizedName).toList());
    }

    @Transactional(readOnly = true)
    public List<DocumentTag> publicCatalogue() {
        return tags.publicCatalogue();
    }

    @Transactional(readOnly = true)
    public List<DocumentTag> publicDocumentTags(String slug) {
        return tags.publicDocumentTags(slug)
                .orElseThrow(
                        () ->
                                new ContentException(
                                        ContentErrorCode.PUBLIC_DOCUMENT_NOT_FOUND,
                                        "Public document was not found"));
    }

    private static List<TagName> normalize(List<String> input) {
        if (input == null || input.size() > MAX_TAGS) {
            throw invalid();
        }
        Map<String, TagName> unique = new TreeMap<>();
        for (String name : input) {
            TagName value = TagName.from(name);
            unique.putIfAbsent(value.normalizedName(), value);
        }
        return List.copyOf(unique.values());
    }

    private static ContentException invalid() {
        return new ContentException(
                ContentErrorCode.DOCUMENT_VALIDATION_FAILED, "Invalid document tags");
    }

    private static ContentException notFound() {
        return new ContentException(ContentErrorCode.DOCUMENT_NOT_FOUND, "Document was not found");
    }

    public record TaggedDocument(DocumentAggregate document, List<DocumentTag> tags) {}
}
