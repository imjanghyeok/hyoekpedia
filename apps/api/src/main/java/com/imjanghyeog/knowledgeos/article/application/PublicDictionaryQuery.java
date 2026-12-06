package com.imjanghyeog.knowledgeos.article.application;

import java.util.Comparator;
import java.util.List;
import com.imjanghyeog.knowledgeos.article.application.ContentErrorCode;
import com.imjanghyeog.knowledgeos.article.application.ContentException;
import com.imjanghyeog.knowledgeos.article.application.DocumentPage;
import com.imjanghyeog.knowledgeos.article.domain.ArticleSection;
import com.imjanghyeog.knowledgeos.article.domain.KnowledgeMaturity;
import com.imjanghyeog.knowledgeos.article.domain.TagName;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Match only eligible published metadata, before counts and pagination. */
@Service
@Transactional(readOnly = true)
public class PublicDictionaryQuery {
    private final JdbcClient jdbc;
    private final PublicTermCatalogue catalogue;

    public PublicDictionaryQuery(JdbcClient jdbc, PublicTermCatalogue catalogue) {
        this.jdbc = jdbc;
        this.catalogue = catalogue;
    }

    public DocumentPage<Match> dictionary(String query, int page, int size) {
        String keyword = query == null ? "" : query.strip();
        validate(keyword, query, page, size);
        var matches =
                eligible(true, null).stream()
                        .map(document -> match(document, keyword))
                        .filter(match -> match != null)
                        .sorted(
                                Comparator.comparingInt(Match::rank)
                                        .thenComparing(
                                                match -> match.document().title(),
                                                String.CASE_INSENSITIVE_ORDER)
                                        .thenComparing(match -> match.document().slug()))
                        .toList();
        return page(matches, page, size);
    }

    public DocumentPage<Match> term(String tag, int page, int size) {
        validate(tag, tag, page, size);
        String normalized = TagName.from(tag).normalizedName();
        var definition = catalogue.forPublishedTag(normalized, tag);
        var matches =
                eligible(false, normalized).stream()
                        .map(
                                document -> {
                                    boolean exact =
                                            PublicTermCatalogue.normalize(document.title())
                                                            .equals(
                                                                    PublicTermCatalogue.normalize(
                                                                            definition.title()))
                                                    || definition.aliases().stream()
                                                            .anyMatch(
                                                                    alias ->
                                                                            PublicTermCatalogue
                                                                                    .normalize(
                                                                                            alias)
                                                                                    .equals(
                                                                                            PublicTermCatalogue
                                                                                                    .normalize(
                                                                                                            document
                                                                                                                    .title())));
                                    return new Match(
                                            document,
                                            exact ? "TITLE" : "TAG",
                                            exact ? document.title() : definition.title(),
                                            exact ? 0 : 1);
                                })
                        .sorted(
                                Comparator.comparingInt(Match::rank)
                                        .thenComparing(
                                                match -> match.document().publishedAt(),
                                                Comparator.reverseOrder())
                                        .thenComparing(match -> match.document().slug()))
                        .toList();
        return page(matches, page, size);
    }

    private Match match(PublicDocumentSummary document, String query) {
        if (query.isEmpty()) return new Match(document, null, null, 0);
        String needle = PublicTermCatalogue.normalize(query);
        String title = PublicTermCatalogue.normalize(document.title());
        if (title.equals(needle)) return new Match(document, "TITLE", document.title(), 0);
        var aliases = catalogue.aliasesForPublishedTitle(document.title());
        for (String alias : aliases) {
            if (PublicTermCatalogue.normalize(alias).equals(needle))
                return new Match(document, "ALIAS", alias, 1);
        }
        if (title.contains(needle)) return new Match(document, "TITLE", document.title(), 2);
        for (String alias : aliases) {
            if (PublicTermCatalogue.normalize(alias).contains(needle))
                return new Match(document, "ALIAS", alias, 3);
        }
        return null;
    }

    private List<PublicDocumentSummary> eligible(boolean dictionary, String tag) {
        String sql =
                """
                SELECT s.title,s.slug,s.summary,s.knowledge_maturity,s.published_at,s.updated_at,s.article_section
                FROM public_articles s WHERE TRUE
                """;
        if (dictionary) sql += " AND s.article_section='DICTIONARY'";
        if (tag != null)
            sql +=
                    " AND EXISTS (SELECT 1 FROM document_tags pt WHERE pt.document_id=s.document_id AND pt.normalized_name=:tag)";
        var statement = jdbc.sql(sql);
        if (tag != null) statement = statement.param("tag", tag);
        return statement
                .query(
                        (rs, row) ->
                                new PublicDocumentSummary(
                                        rs.getString("title"),
                                        rs.getString("slug"),
                                        rs.getString("summary"),
                                        KnowledgeMaturity.valueOf(
                                                rs.getString("knowledge_maturity")),
                                        rs.getTimestamp("published_at").toInstant(),
                                        rs.getTimestamp("updated_at").toInstant(),
                                        ArticleSection.valueOf(rs.getString("article_section"))))
                .list();
    }

    private static void validate(String keyword, String raw, int page, int size) {
        if (keyword.length() > 120
                || (raw != null && raw.codePoints().anyMatch(Character::isISOControl))
                || page < 0
                || size < 1
                || size > 100) {
            throw new ContentException(
                    ContentErrorCode.PUBLICATION_VALIDATION_FAILED,
                    "Invalid dictionary query or page");
        }
    }

    private static DocumentPage<Match> page(List<Match> matches, int page, int size) {
        long offset = (long) page * size;
        var items =
                offset >= matches.size()
                        ? List.<Match>of()
                        : matches.subList(
                                (int) offset, (int) Math.min(offset + size, matches.size()));
        return new DocumentPage<>(
                items, page, size, matches.size(), (matches.size() + size - 1) / size);
    }

    public record Match(
            PublicDocumentSummary document,
            String matchedBy,
            String matchedText,
            @com.fasterxml.jackson.annotation.JsonIgnore int rank) {}
}
