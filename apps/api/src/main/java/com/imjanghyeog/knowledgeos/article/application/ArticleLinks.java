package com.imjanghyeog.knowledgeos.article.application;

import java.util.List;
import java.util.UUID;

public record ArticleLinks(
        List<String> tags,
        List<UUID> relatedArticleIds,
        List<UUID> visualIds,
        List<UUID> seriesIds,
        List<UUID> prerequisiteArticleIds) {}
