package com.imjanghyeog.knowledgeos.article.application;

import java.util.UUID;
import com.imjanghyeog.knowledgeos.article.domain.DocumentLifecycle;
import com.imjanghyeog.knowledgeos.article.domain.DocumentVisibility;

public record RelatedDocument(
        UUID id,
        String title,
        String slug,
        DocumentLifecycle lifecycle,
        DocumentVisibility visibility) {}
