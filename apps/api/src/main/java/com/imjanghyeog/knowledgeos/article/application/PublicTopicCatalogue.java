package com.imjanghyeog.knowledgeos.article.application;

import java.io.IOException;
import java.util.HashSet;
import java.util.List;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.imjanghyeog.knowledgeos.article.application.ContentErrorCode;
import com.imjanghyeog.knowledgeos.article.application.ContentException;
import com.imjanghyeog.knowledgeos.article.domain.TagName;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

/** Explicit reading groups over existing flat tags, never document metadata mutations. */
@Component
public class PublicTopicCatalogue {
    private final List<Definition> definitions;

    public PublicTopicCatalogue() {
        try (var input = new ClassPathResource("public-topics.json").getInputStream()) {
            definitions = List.of(new ObjectMapper().readValue(input, Definition[].class));
        } catch (IOException exception) {
            throw new IllegalStateException("Cannot read public topic configuration", exception);
        }
        var slugs = new HashSet<String>();
        if (definitions.isEmpty() || definitions.size() > 32) {
            throw new IllegalStateException("Configure between 1 and 32 public topics");
        }
        for (Definition definition : definitions) {
            if (definition.slug() == null
                    || !definition.slug().matches("[a-z0-9]+(?:-[a-z0-9]+)*")
                    || definition.slug().length() > 80
                    || !slugs.add(definition.slug())
                    || definition.title() == null
                    || definition.title().isBlank()
                    || definition.title().length() > 80
                    || definition.tags() == null
                    || definition.tags().isEmpty()
                    || definition.tags().size() > 100) {
                throw new IllegalStateException("Invalid public topic configuration");
            }
            for (String tag : definition.tags()) {
                if (!TagName.from(tag).normalizedName().equals(tag)) {
                    throw new IllegalStateException("Public topic tags must be normalized");
                }
            }
        }
    }

    public List<Definition> definitions() {
        return definitions;
    }

    public Definition require(String slug) {
        return definitions.stream()
                .filter(topic -> topic.slug().equals(slug))
                .findFirst()
                .orElseThrow(
                        () ->
                                new ContentException(
                                        ContentErrorCode.PUBLICATION_VALIDATION_FAILED,
                                        "Unknown public topic"));
    }

    public record Definition(String slug, String title, List<String> tags) {
        public Definition {
            tags = tags == null ? null : List.copyOf(tags);
        }
    }
}
