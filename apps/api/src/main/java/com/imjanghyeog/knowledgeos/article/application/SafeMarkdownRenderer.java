package com.imjanghyeog.knowledgeos.article.application;

import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.article.application.ManagedImageReferences;

import org.commonmark.Extension;
import org.commonmark.ext.gfm.tables.TablesExtension;
import org.commonmark.node.AbstractVisitor;
import org.commonmark.node.Heading;
import org.commonmark.node.Code;
import org.commonmark.node.Image;
import org.commonmark.node.Node;
import org.commonmark.node.Text;
import org.commonmark.parser.Parser;
import org.commonmark.renderer.html.AttributeProvider;
import org.commonmark.renderer.html.HtmlRenderer;
import org.owasp.html.HtmlPolicyBuilder;
import org.owasp.html.PolicyFactory;
import org.springframework.stereotype.Component;

@Component
public class SafeMarkdownRenderer {

    public static final String POLICY_VERSION = "commonmark-blog-v3";
    private static final String LINK_REL = "nofollow noopener noreferrer";

    private static final List<Extension> EXTENSIONS = List.of(TablesExtension.create());

    private final Parser parser =
            Parser.builder().extensions(EXTENSIONS).maxOpenBlockParsers(64).build();
    private final HtmlRenderer renderer =
            HtmlRenderer.builder()
                    .extensions(EXTENSIONS)
                    .attributeProviderFactory(context -> new HeadingIdentifiers())
                    .escapeHtml(true)
                    .sanitizeUrls(true)
                    .percentEncodeUrls(true)
                    .build();
    private final PolicyFactory sanitizer =
            new HtmlPolicyBuilder()
                    .allowElements(
                            "p",
                            "h1",
                            "h2",
                            "h3",
                            "h4",
                            "h5",
                            "h6",
                            "blockquote",
                            "ul",
                            "ol",
                            "li",
                            "pre",
                            "code",
                            "em",
                            "strong",
                            "hr",
                            "br",
                            "table",
                            "thead",
                            "tbody",
                            "tr",
                            "th",
                            "td")
                    .allowAttributes("id")
                    .matching(Pattern.compile("section-[1-9][0-9]*"))
                    .onElements("h1", "h2", "h3", "h4", "h5", "h6")
                    .allowElements(SafeMarkdownRenderer::secureLink, "a")
                    .allowUrlProtocols("http", "https")
                    .allowAttributes("href")
                    .onElements("a")
                    .allowAttributes("rel")
                    .matching(Pattern.compile(Pattern.quote(LINK_REL)))
                    .onElements("a")
                    .allowWithoutAttributes("a")
                    .allowElements("img")
                    .allowAttributes("src")
                    .matching(Pattern.compile("/api/(public|workspace)/assets/[0-9a-f-]{36}"))
                    .onElements("img")
                    .allowAttributes("alt", "title")
                    .onElements("img")
                    .toFactory();

    public RenderedMarkdown render(String markdown) {
        return render(markdown, false);
    }

    public RenderedMarkdown renderWorkspace(String markdown) {
        return render(markdown, true);
    }

    private RenderedMarkdown render(String markdown, boolean workspace) {
        Node document = parser.parse(markdown == null ? "" : markdown);
        document.accept(new ManagedImageVisitor(workspace));
        return new RenderedMarkdown(sanitizer.sanitize(renderer.render(document)), POLICY_VERSION);
    }

    private static String secureLink(String elementName, List<String> attributes) {
        for (int index = attributes.size() - 2; index >= 0; index -= 2) {
            if ("rel".equals(attributes.get(index))) {
                attributes.remove(index + 1);
                attributes.remove(index);
            }
        }
        attributes.add("rel");
        attributes.add(LINK_REL);
        return elementName;
    }

    // A fresh provider is created per render: numbering cannot leak across requests.
    // Fixed prefixes avoid author-controlled IDs and collisions with application landmarks.
    private static final class HeadingIdentifiers implements AttributeProvider {
        private int position;

        @Override
        public void setAttributes(Node node, String tagName, Map<String, String> attributes) {
            if (node instanceof Heading) {
                attributes.put("id", "section-" + ++position);
            }
        }
    }

    private static final class ManagedImageVisitor extends AbstractVisitor {
        private final boolean workspace;

        private ManagedImageVisitor(boolean workspace) {
            this.workspace = workspace;
        }

        @Override
        public void visit(Image image) {
            UUID assetId = ManagedImageReferences.assetId(image.getDestination());
            if (assetId != null) {
                image.setDestination(
                        "/api/" + (workspace ? "workspace" : "public") + "/assets/" + assetId);
                return;
            }
            StringBuilder alternative = new StringBuilder();
            appendText(image.getFirstChild(), alternative);
            image.insertBefore(new Text(alternative.toString()));
            image.unlink();
        }

        private static void appendText(Node node, StringBuilder target) {
            Node current = node;
            while (current != null) {
                if (current instanceof Text text) {
                    target.append(text.getLiteral());
                } else if (current instanceof Code code) {
                    target.append(code.getLiteral());
                } else if (current.getFirstChild() != null) {
                    appendText(current.getFirstChild(), target);
                }
                current = current.getNext();
            }
        }
    }

    public record RenderedMarkdown(String html, String policyVersion) {}
}
