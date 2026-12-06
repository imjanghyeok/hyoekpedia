package com.imjanghyeog.knowledgeos.article.application;

/** Connection work is reserved in the caller's existing save/publication transaction. */
public interface ConnectionAnalysisPort {
    void lock(String ownerId);

    void schedule(String ownerId);
}
