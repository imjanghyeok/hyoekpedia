package com.imjanghyeog.knowledgeos.article.application;

import java.io.IOException;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.imjanghyeog.knowledgeos.article.domain.TagName;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

/** Aliases annotate eligible published tags; configuration alone never creates a public term. */
@Component
public class PublicTermCatalogue {
    private final Map<String, Definition> definitions = new HashMap<>();

    public PublicTermCatalogue() {
        try (var input = new ClassPathResource("public-term-aliases.json").getInputStream()) {
            var entries = new ObjectMapper().readValue(input, Definition[].class);
            if (entries.length > 500) throw new IllegalStateException("Too many term aliases");
            for (var entry : entries) {
                if (entry.tag() == null
                        || !TagName.from(entry.tag()).normalizedName().equals(entry.tag())
                        || !validLabel(entry.title())
                        || entry.aliases() == null
                        || entry.aliases().size() > 20
                        || entry.aliases().stream().anyMatch(alias -> !validLabel(alias))
                        || definitions.putIfAbsent(entry.tag(), entry) != null) {
                    throw new IllegalStateException("Invalid public term aliases");
                }
            }
        } catch (IOException exception) {
            throw new IllegalStateException("Cannot read public term aliases", exception);
        }
    }

    private static boolean validLabel(String value) {
        return value != null
                && !value.isBlank()
                && value.length() <= 120
                && value.codePoints().noneMatch(Character::isISOControl);
    }

    public Definition forPublishedTag(String tag, String displayName) {
        return definitions.getOrDefault(tag, new Definition(tag, displayName, List.of()));
    }

    public List<String> aliasesForPublishedTitle(String title) {
        return definitions.values().stream()
                .filter(definition -> normalize(definition.title()).equals(normalize(title)))
                .flatMap(definition -> definition.aliases().stream())
                .distinct()
                .sorted()
                .toList();
    }

    static String normalize(String value) {
        return value.toLowerCase(java.util.Locale.ROOT).replaceAll("\\s+", "");
    }

    public record Definition(String tag, String title, List<String> aliases) {
        public Definition {
            aliases = aliases == null ? null : List.copyOf(aliases);
        }
    }
}
