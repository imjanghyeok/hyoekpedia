package com.imjanghyeog.knowledgeos.article.application;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class InternalArticleLinksTests {
    @Test
    void onlyActualInternalMarkdownLinksBecomeCandidates() {
        var parser = new InternalArticleLinks("https://knowledge.example.test");
        assertThat(
                        parser.slugs(
                                """
            [first](/knowledge/first#section) [same](https://knowledge.example.test/knowledge/second?q=x)
            [reference][r]

            [r]: /knowledge/third

            `[code](/knowledge/secret-code)`
            ```md
            [fenced](/knowledge/secret-fenced)
            ```
            ![image](/knowledge/secret-image)
            <a href="/knowledge/secret-html">html</a>
            [external](https://evil.example/knowledge/secret-external)
            [relative](//knowledge.example.test/knowledge/secret-relative)
            [unsafe](javascript:alert)
            """))
                .containsExactly("first", "second", "third");
    }
}
