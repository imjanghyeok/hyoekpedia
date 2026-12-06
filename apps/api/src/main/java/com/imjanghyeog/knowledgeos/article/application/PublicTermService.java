package com.imjanghyeog.knowledgeos.article.application;

import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import com.imjanghyeog.knowledgeos.article.application.ContentErrorCode;
import com.imjanghyeog.knowledgeos.article.application.ContentException;
import com.imjanghyeog.knowledgeos.article.application.DocumentPage;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PublicTermService {
    private final JdbcClient jdbc;
    private final PublicTermCatalogue aliases;

    public PublicTermService(JdbcClient jdbc, PublicTermCatalogue aliases) {
        this.jdbc = jdbc;
        this.aliases = aliases;
    }

    @Transactional(readOnly = true)
    public DocumentPage<Term> list(String letter, int page, int size) {
        return list(letter, page, size, null);
    }

    @Transactional(readOnly = true)
    public DocumentPage<Term> list(String letter, int page, int size, String query) {
        String keyword = query == null ? "" : query.strip();
        if (keyword.length() > 120
                || (query != null && query.codePoints().anyMatch(Character::isISOControl))) {
            throw new ContentException(
                    ContentErrorCode.PUBLICATION_VALIDATION_FAILED, "Invalid term keyword");
        }
        String needle = normalize(keyword);
        if (page < 0
                || size < 1
                || size > 100
                || (letter != null && !letter.matches("[A-Zㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎ#]"))) {
            throw new ContentException(
                    ContentErrorCode.PUBLICATION_VALIDATION_FAILED,
                    "Invalid term index page or letter");
        }
        // Published tags and eligible articles are joined before aliases, counting or pagination.
        var terms =
                jdbc
                        .sql(
                                """
            SELECT t.normalized_name,t.display_name,count(DISTINCT s.document_id) AS documents
            FROM tags t JOIN document_tags pt ON pt.normalized_name=t.normalized_name
            JOIN public_articles s ON s.document_id=pt.document_id
            GROUP BY t.normalized_name,t.display_name
            """)
                        .query(
                                (rs, row) -> {
                                    var definition =
                                            aliases.forPublishedTag(
                                                    rs.getString("normalized_name"),
                                                    rs.getString("display_name"));
                                    return new Term(
                                            definition.tag(),
                                            definition.title(),
                                            definition.aliases(),
                                            group(definition.title()),
                                            rs.getLong("documents"));
                                })
                        .list()
                        .stream()
                        .filter(
                                term ->
                                        letter == null
                                                || term.letter().equals(letter)
                                                || term.aliases().stream()
                                                        .anyMatch(
                                                                alias ->
                                                                        group(alias)
                                                                                .equals(letter)))
                        .filter(
                                term ->
                                        needle.isEmpty()
                                                || normalize(term.title()).contains(needle)
                                                || normalize(term.tag()).contains(needle)
                                                || term.aliases().stream()
                                                        .anyMatch(
                                                                alias ->
                                                                        normalize(alias)
                                                                                .contains(needle)))
                        .sorted(
                                Comparator.comparing(Term::title, String.CASE_INSENSITIVE_ORDER)
                                        .thenComparing(Term::tag))
                        .toList();
        long offset = (long) page * size;
        var items =
                offset >= terms.size()
                        ? List.<Term>of()
                        : terms.subList((int) offset, (int) Math.min(offset + size, terms.size()));
        return new DocumentPage<>(
                items, page, size, terms.size(), (terms.size() + size - 1) / size);
    }

    private static String normalize(String value) {
        return value.toLowerCase(Locale.ROOT).replaceAll("\\s+", "");
    }

    static String group(String title) {
        char first = Character.toUpperCase(title.charAt(0));
        if (first >= 'A' && first <= 'Z') return String.valueOf(first);
        if (first >= '가' && first <= '힣') {
            return String.valueOf("ㄱㄱㄴㄷㄷㄹㅁㅂㅂㅅㅅㅇㅈㅈㅊㅋㅌㅍㅎ".charAt((first - '가') / 588));
        }
        return "#";
    }

    public record Term(
            String tag, String title, List<String> aliases, String letter, long documentCount) {}
}
