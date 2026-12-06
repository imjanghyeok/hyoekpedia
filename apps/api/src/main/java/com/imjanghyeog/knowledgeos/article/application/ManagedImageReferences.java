package com.imjanghyeog.knowledgeos.article.application;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

import org.commonmark.ext.gfm.tables.TablesExtension;
import org.commonmark.node.AbstractVisitor;
import org.commonmark.node.Image;
import org.commonmark.parser.Parser;

/** Shares CommonMark parsing with rendering; text/code/link URLs do not grant image access. */
public final class ManagedImageReferences {
    private static final Pattern DESTINATION =
            Pattern.compile("asset:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}");
    private static final Parser PARSER =
            Parser.builder()
                    .extensions(List.of(TablesExtension.create()))
                    .maxOpenBlockParsers(64)
                    .build();

    private ManagedImageReferences() {}

    public static UUID assetId(String destination) {
        return destination != null && DESTINATION.matcher(destination).matches()
                ? UUID.fromString(destination.substring(6))
                : null;
    }

    public static Set<UUID> extract(String markdown) {
        Set<UUID> result = new LinkedHashSet<>();
        PARSER.parse(markdown == null ? "" : markdown)
                .accept(
                        new AbstractVisitor() {
                            @Override
                            public void visit(Image image) {
                                UUID id = assetId(image.getDestination());
                                if (id != null) {
                                    result.add(id);
                                }
                            }
                        });
        return result;
    }
}
