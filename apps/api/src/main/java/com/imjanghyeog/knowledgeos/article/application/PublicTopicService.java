package com.imjanghyeog.knowledgeos.article.application;

import com.imjanghyeog.knowledgeos.article.domain.ArticleSection;
import java.util.List;

import com.imjanghyeog.knowledgeos.article.application.ContentErrorCode;
import com.imjanghyeog.knowledgeos.article.application.ContentException;
import com.imjanghyeog.knowledgeos.article.application.DocumentPage;
import com.imjanghyeog.knowledgeos.article.domain.TagName;
import com.imjanghyeog.knowledgeos.article.persistence.PublicDocumentQueryRepository;
import com.imjanghyeog.knowledgeos.article.persistence.PublicSearchQueryPlan;
import com.imjanghyeog.knowledgeos.article.persistence.PublicTopicCountRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PublicTopicService {
    private final PublicTopicCatalogue catalogue;
    private final PublicTopicCountRepository counts;
    private final PublicDocumentQueryRepository documents;
    private final PublicSearchQueryPlan searchQueryPlan;

    public PublicTopicService(
            PublicTopicCatalogue catalogue,
            PublicTopicCountRepository counts,
            PublicDocumentQueryRepository documents,
            PublicSearchQueryPlan searchQueryPlan) {
        this.catalogue = catalogue;
        this.counts = counts;
        this.documents = documents;
        this.searchQueryPlan = searchQueryPlan;
    }

    @Transactional(readOnly = true)
    public Catalogue catalogue() {
        return catalogue(null);
    }

    @Transactional(readOnly = true)
    public Catalogue catalogue(ArticleSection section) {
        var count =
                section == null
                        ? counts.count(catalogue.definitions())
                        : counts.count(catalogue.definitions(), section);
        return new Catalogue(
                catalogue.definitions().stream()
                        .map(
                                topic ->
                                        new Topic(
                                                topic.slug(),
                                                topic.title(),
                                                count.getOrDefault(topic.slug(), 0L)))
                        .toList(),
                count.get("__all__"));
    }

    @Transactional(readOnly = true)
    public DocumentPage<PublicDocumentSummary> list(
            String slug, int page, int size, String q, String tag) {
        return list(slug, page, size, q, tag, null);
    }

    @Transactional(readOnly = true)
    public DocumentPage<PublicDocumentSummary> list(
            String slug, int page, int size, String q, String tag, ArticleSection section) {
        var topic = catalogue.require(slug);
        String term = q == null ? "" : q.trim();
        if (page < 0 || size < 1 || size > 100 || term.length() > 200 || term.indexOf('\0') >= 0) {
            throw new ContentException(
                    ContentErrorCode.PUBLICATION_VALIDATION_FAILED,
                    "Invalid public topic page or query");
        }
        String normalizedTag = tag == null ? null : TagName.from(tag).normalizedName();
        String pattern = "%" + term.replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
        var pageable =
                PageRequest.of(
                        page, size, Sort.by(Sort.Order.desc("publishedAt"), Sort.Order.desc("id")));
        if (!term.isEmpty() || normalizedTag != null) {
            searchQueryPlan.useCustomPlanForCurrentTransaction();
        }
        var result =
                section == null
                        ? documents.searchPublishedTopic(
                                pattern, normalizedTag, topic.tags(), pageable)
                        : documents.searchPublishedTopicSection(
                                pattern, normalizedTag, topic.tags(), section, pageable);
        return new DocumentPage<>(
                result.getContent(),
                result.getNumber(),
                result.getSize(),
                result.getTotalElements(),
                result.getTotalPages());
    }

    public record Topic(String slug, String title, long documentCount) {}

    public record Catalogue(List<Topic> items, long totalDocuments) {}
}
