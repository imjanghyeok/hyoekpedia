package com.imjanghyeog.knowledgeos.visual.application;

import java.util.List;

public record VisualProjectPage<T>(
        List<T> items, int page, int size, long totalElements, int totalPages) {}
