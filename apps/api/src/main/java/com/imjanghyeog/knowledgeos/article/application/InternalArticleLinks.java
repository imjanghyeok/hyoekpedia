package com.imjanghyeog.knowledgeos.article.application;

import java.net.URI;
import java.util.LinkedHashSet;
import java.util.Set;

import org.commonmark.node.AbstractVisitor;
import org.commonmark.node.Link;
import org.commonmark.parser.Parser;

final class InternalArticleLinks {
    private final Parser parser = Parser.builder().build();
    private final URI origin;

    InternalArticleLinks(String applicationBaseUrl) {
        origin = URI.create(applicationBaseUrl);
    }

    Set<String> slugs(String markdown) {
        Set<String> result = new LinkedHashSet<>();
        parser.parse(markdown)
                .accept(
                        new AbstractVisitor() {
                            @Override
                            public void visit(Link link) {
                                try {
                                    URI uri = URI.create(link.getDestination());
                                    boolean local =
                                            !uri.isAbsolute() && uri.getRawAuthority() == null;
                                    boolean sameOrigin =
                                            origin.getScheme().equalsIgnoreCase(uri.getScheme())
                                                    && origin.getHost() != null
                                                    && origin.getHost()
                                                            .equalsIgnoreCase(uri.getHost())
                                                    && origin.getPort() == uri.getPort();
                                    String path = uri.getRawPath();
                                    if ((local || sameOrigin)
                                            && path != null
                                            && path.matches(
                                                    "/knowledge/[a-z0-9][a-z0-9-]{0,159}/?")) {
                                        String slug =
                                                path.substring("/knowledge/".length())
                                                        .replaceAll("/$", "");
                                        if (result.size() < 128) result.add(slug);
                                    }
                                } catch (IllegalArgumentException ignored) {
                                    // Invalid Markdown destinations are not candidates; never echo
                                    // the destination.
                                }
                            }
                        });
        return result;
    }
}
