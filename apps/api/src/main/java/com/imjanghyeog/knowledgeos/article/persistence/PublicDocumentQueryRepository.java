package com.imjanghyeog.knowledgeos.article.persistence;

import com.imjanghyeog.knowledgeos.article.domain.ArticleSection;
import java.util.Optional;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.article.application.PublicDocumentSource;
import com.imjanghyeog.knowledgeos.article.application.PublicDocumentSummary;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

public interface PublicDocumentQueryRepository extends Repository<PublicArticleRow, UUID> {

    @Query(
            """
            select new com.imjanghyeog.knowledgeos.article.application.PublicDocumentSource(
                d.id, d.title, d.slug, d.summary, d.contentMarkdown, d.visibility, d.knowledgeMaturity,
                d.publishedAt, d.updatedAt, d.articleSection)
            from PublicArticleRow d
            where d.slug = :slug
            """)
    Optional<PublicDocumentSource> findPublishedDirectlyBySlug(@Param("slug") String slug);

    @Query(
            value =
                    """
            select new com.imjanghyeog.knowledgeos.article.application.PublicDocumentSummary(
                d.title, d.slug, d.summary, d.knowledgeMaturity, d.publishedAt, d.updatedAt, d.articleSection)
            from PublicArticleRow d
            """,
            countQuery =
                    """
            select count(d.id)
            from PublicArticleRow d
            """)
    Page<PublicDocumentSummary> findPublishedPublic(Pageable pageable);

    @Query(
            value =
                    """
            select new com.imjanghyeog.knowledgeos.article.application.PublicDocumentSummary(
                d.title, d.slug, d.summary, d.knowledgeMaturity, d.publishedAt, d.updatedAt, d.articleSection)
            from PublicArticleRow d
            where (:tag is null or exists (select 1 from ArticleTagRow pt
                   where pt.documentId=d.id and pt.normalizedName=:tag))
              and (lower(d.title) like lower(:pattern) escape '!'
                   or lower(d.contentMarkdown) like lower(:pattern) escape '!')
            """,
            countQuery =
                    """
            select count(d.id)
            from PublicArticleRow d
            where (:tag is null or exists (select 1 from ArticleTagRow pt
                   where pt.documentId=d.id and pt.normalizedName=:tag))
              and (lower(d.title) like lower(:pattern) escape '!'
                   or lower(d.contentMarkdown) like lower(:pattern) escape '!')
            """)
    Page<PublicDocumentSummary> searchPublishedPublic(
            @Param("pattern") String pattern, @Param("tag") String tag, Pageable pageable);

    @Query(
            value =
                    """
            select new com.imjanghyeog.knowledgeos.article.application.PublicDocumentSummary(
                d.title, d.slug, d.summary, d.knowledgeMaturity, d.publishedAt, d.updatedAt, d.articleSection)
            from PublicArticleRow d
            where d.articleSection = :section
              and (:tag is null or exists (select 1 from ArticleTagRow pt
                   where pt.documentId=d.id and pt.normalizedName=:tag))
              and (lower(d.title) like lower(:pattern) escape '!'
                   or lower(d.contentMarkdown) like lower(:pattern) escape '!')
            """,
            countQuery =
                    """
            select count(d.id)
            from PublicArticleRow d
            where d.articleSection = :section
              and (:tag is null or exists (select 1 from ArticleTagRow pt
                   where pt.documentId=d.id and pt.normalizedName=:tag))
              and (lower(d.title) like lower(:pattern) escape '!'
                   or lower(d.contentMarkdown) like lower(:pattern) escape '!')
            """)
    Page<PublicDocumentSummary> searchPublishedSection(
            @Param("pattern") String pattern,
            @Param("tag") String tag,
            @Param("section") ArticleSection section,
            Pageable pageable);

    @Query(
            value =
                    """
            select new com.imjanghyeog.knowledgeos.article.application.PublicDocumentSummary(
                d.title, d.slug, d.summary, d.knowledgeMaturity, d.publishedAt, d.updatedAt, d.articleSection)
            from PublicArticleRow d
            where exists (select 1 from ArticleTagRow topicTag
                   where topicTag.documentId=d.id and topicTag.normalizedName in :topicTags)
              and (:tag is null or exists (select 1 from ArticleTagRow pt
                   where pt.documentId=d.id and pt.normalizedName=:tag))
              and (lower(d.title) like lower(:pattern) escape '!'
                   or lower(d.contentMarkdown) like lower(:pattern) escape '!')
            """,
            countQuery =
                    """
            select count(d.id)
            from PublicArticleRow d
            where exists (select 1 from ArticleTagRow topicTag
                   where topicTag.documentId=d.id and topicTag.normalizedName in :topicTags)
              and (:tag is null or exists (select 1 from ArticleTagRow pt
                   where pt.documentId=d.id and pt.normalizedName=:tag))
              and (lower(d.title) like lower(:pattern) escape '!'
                   or lower(d.contentMarkdown) like lower(:pattern) escape '!')
            """)
    Page<PublicDocumentSummary> searchPublishedTopic(
            @Param("pattern") String pattern,
            @Param("tag") String tag,
            @Param("topicTags") java.util.List<String> topicTags,
            Pageable pageable);

    @Query(
            value =
                    """
            select new com.imjanghyeog.knowledgeos.article.application.PublicDocumentSummary(
                d.title, d.slug, d.summary, d.knowledgeMaturity, d.publishedAt, d.updatedAt, d.articleSection)
            from PublicArticleRow d
            where d.articleSection = :section
              and exists (select 1 from ArticleTagRow topicTag
                   where topicTag.documentId=d.id and topicTag.normalizedName in :topicTags)
              and (:tag is null or exists (select 1 from ArticleTagRow pt
                   where pt.documentId=d.id and pt.normalizedName=:tag))
              and (lower(d.title) like lower(:pattern) escape '!'
                   or lower(d.contentMarkdown) like lower(:pattern) escape '!')
            """,
            countQuery =
                    """
            select count(d.id)
            from PublicArticleRow d
            where d.articleSection = :section
              and exists (select 1 from ArticleTagRow topicTag
                   where topicTag.documentId=d.id and topicTag.normalizedName in :topicTags)
              and (:tag is null or exists (select 1 from ArticleTagRow pt
                   where pt.documentId=d.id and pt.normalizedName=:tag))
              and (lower(d.title) like lower(:pattern) escape '!'
                   or lower(d.contentMarkdown) like lower(:pattern) escape '!')
            """)
    Page<PublicDocumentSummary> searchPublishedTopicSection(
            @Param("pattern") String pattern,
            @Param("tag") String tag,
            @Param("topicTags") java.util.List<String> topicTags,
            @Param("section") ArticleSection section,
            Pageable pageable);
}
