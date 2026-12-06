package com.imjanghyeog.knowledgeos.article.application;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class SafeMarkdownRendererTests {

    private final SafeMarkdownRenderer renderer = new SafeMarkdownRenderer();

    @Test
    void rendersCommonMarkWithAStableAllowlistAndSafeLinks() {
        SafeMarkdownRenderer.RenderedMarkdown result =
                renderer.render(
                        """
                # Heading

                **Strong** and [external](https://example.com/path?q=one).

                - one
                - two

                ```html
                <script>alert('code')</script>
                ```
                """);

        assertThat(result.policyVersion()).isEqualTo("commonmark-blog-v3");
        assertThat(result.html())
                .contains("<h1 id=\"section-1\">Heading</h1>", "<strong>Strong</strong>", "<ul>");
        assertThat(result.html()).contains("rel=\"nofollow noopener noreferrer\"");
        assertThat(result.html()).contains("&lt;script&gt;alert(&#39;code&#39;)&lt;/script&gt;");
    }

    @Test
    void removesExecutableMarkupUnsafeProtocolsAndRemoteImages() {
        String html =
                renderer.render(
                                """
                <script>alert(1)</script>
                <svg onload="alert(2)"><a href="javascript:alert(3)">raw</a></svg>

                [javascript](javascript:alert(4))
                [data](data:text/html;base64,PHNjcmlwdD4=)
                ![tracking pixel](https://tracker.example/pixel.gif)
                """)
                        .html();

        assertThat(html)
                .doesNotContain(
                        "<script", "<svg", "<img", "href=\"javascript:", "href=\"data:text/html");
        assertThat(html).contains("tracking pixel");
    }

    @Test
    void dropsUnapprovedAttributesEvenWhenRenderedHtmlIsSanitizedAgain() {
        String html =
                renderer.render(
                                """
                <a href="https://example.com" target="_blank" onclick="alert(1)">raw link</a>

                [safe link](https://example.com)
                """)
                        .html();

        assertThat(html).doesNotContain("target=", "onclick=");
        assertThat(html)
                .contains(
                        "<a href=\"https://example.com\" rel=\"nofollow noopener noreferrer\">safe link</a>");
    }

    @Test
    void rendersTablesAndResetsUniqueHeadingIdentifiersForEveryRender() {
        String markdown =
                """
                ## Same
                ### Same

                | Name | Value |
                | :--- | ---: |
                | **bold** | `code` |
                """;
        String html = renderer.render(markdown).html();
        assertThat(html)
                .contains(
                        "id=\"section-1\"",
                        "id=\"section-2\"",
                        "<table>",
                        "<thead>",
                        "<tbody>",
                        "<th>Name</th>",
                        "<strong>bold</strong>");
        assertThat(html).doesNotContain("style=", "align=");
        assertThat(renderer.render(markdown).html()).isEqualTo(html);
    }

    @Test
    void tableAndHeadingContentCannotCreateExecutableElementsOrAuthorControlledIds() {
        String html =
                renderer.render(
                                """
                ## <img src=x onerror=alert(1)> [bad](javascript:alert(2))

                | <script>alert(3)</script> | link |
                | --- | --- |
                | ![hidden](data:image/svg+xml,test) | [bad](javascript:alert(4)) |

                <h2 id="section-999" onclick="alert(5)">forged</h2>
                """)
                        .html();
        assertThat(html).contains("<h2 id=\"section-1\">", "<table>", "hidden");
        assertThat(html)
                .doesNotContain(
                        "<script", "<img", "<svg", "href=\"javascript:", "<h2 id=\"section-999\"");
    }
}
