package com.imjanghyeog.knowledgeos.article.application;

import java.util.List;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.article.application.ReadingPathService;
import com.imjanghyeog.knowledgeos.article.application.DocumentVisualService;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Component
public class ArticleComposition {
    private final DocumentTagService tags;
    private final DocumentRelationService relations;
    private final DocumentVisualService visuals;
    private final ReadingPathService series;
    private final DocumentPrerequisiteService prerequisites;

    public ArticleComposition(
            DocumentTagService tags,
            DocumentRelationService relations,
            DocumentVisualService visuals,
            ReadingPathService series,
            DocumentPrerequisiteService prerequisites) {
        this.tags = tags;
        this.relations = relations;
        this.visuals = visuals;
        this.series = series;
        this.prerequisites = prerequisites;
    }

    public List<ReadingPathService.ArticleMembership> series(String owner, UUID articleId) {
        return series.articleMemberships(owner, articleId);
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public boolean save(String owner, UUID articleId, ArticleLinks links) {
        if (links == null) {
            return false;
        }
        boolean updatedTags = links.tags() != null && tags.saveArticleTags(articleId, links.tags());
        boolean updatedRelations =
                links.relatedArticleIds() != null
                        && relations.saveArticleRelations(
                                owner, articleId, links.relatedArticleIds());
        boolean updatedVisuals =
                links.visualIds() != null
                        && visuals.saveArticleVisuals(owner, articleId, links.visualIds());
        boolean updatedSeries =
                links.seriesIds() != null
                        && series.saveArticleMemberships(owner, articleId, links.seriesIds());
        boolean updatedPrerequisites =
                links.prerequisiteArticleIds() != null
                        && prerequisites.saveArticlePrerequisites(
                                owner, articleId, links.prerequisiteArticleIds());
        return updatedTags
                || updatedRelations
                || updatedVisuals
                || updatedSeries
                || updatedPrerequisites;
    }
}
