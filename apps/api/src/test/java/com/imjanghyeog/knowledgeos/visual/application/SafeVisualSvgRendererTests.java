package com.imjanghyeog.knowledgeos.visual.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.StringReader;
import java.util.List;
import javax.xml.parsers.DocumentBuilderFactory;

import com.imjanghyeog.knowledgeos.visual.domain.VisualConnection;
import com.imjanghyeog.knowledgeos.visual.domain.VisualElement;
import com.imjanghyeog.knowledgeos.visual.domain.VisualElementType;
import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationException;
import com.imjanghyeog.knowledgeos.visual.domain.VisualScene;
import org.junit.jupiter.api.Test;
import org.xml.sax.InputSource;

class SafeVisualSvgRendererTests {
    private final SafeVisualSvgRenderer renderer = new SafeVisualSvgRenderer();

    private VisualElement element(String id, String text, boolean hidden) {
        return new VisualElement(
                id, VisualElementType.TEXT, text, 10, 20, 900, 900, 0, true, hidden);
    }

    private VisualScene scene(List<VisualElement> elements, List<VisualConnection> connections) {
        return new VisualScene(
                "PRIVATE_SCENE_ID", 1080, 1920, 1000, elements, connections, List.of());
    }

    @Test
    void rendersRealCircleAndSemanticTypographyWithoutArbitraryStyles() throws Exception {
        var circle =
                new VisualElement(
                        "private-circle",
                        VisualElementType.CIRCLE,
                        "A",
                        100,
                        200,
                        340,
                        200,
                        0,
                        false,
                        false);
        var headline =
                new VisualElement(
                        "private-title",
                        VisualElementType.HEADLINE,
                        "핵심 메시지",
                        60,
                        30,
                        960,
                        150,
                        0,
                        false,
                        false);
        var annotation =
                new VisualElement(
                        "private-note",
                        VisualElementType.ANNOTATION,
                        "설명용 예시",
                        60,
                        600,
                        960,
                        80,
                        0,
                        false,
                        false);
        String svg = renderer.render(scene(List.of(circle, headline, annotation), List.of()));
        DocumentBuilderFactory.newInstance()
                .newDocumentBuilder()
                .parse(new InputSource(new StringReader(svg)));
        assertThat(svg)
                .contains(
                        "<circle cx=\"270.0\" cy=\"300.0\" r=\"100.0\"",
                        "font-size=\"52\"",
                        "font-size=\"28\"");
        assertThat(svg).doesNotContain("<ellipse", "private-circle", "private-title", "style=");
    }

    @Test
    void rejectsGraphicsWhoseNonReferenceNumericValueWouldDisappear() {
        var graphic =
                new com.imjanghyeog.knowledgeos.visual.domain.VisualGraphic(
                        "counter",
                        com.imjanghyeog.knowledgeos.visual.domain.VisualGraphic.Kind.COUNTER,
                        80,
                        200,
                        240,
                        160,
                        "값",
                        "abcdefghijklmnop",
                        1000000,
                        "CYAN",
                        false,
                        List.of(
                                new com.imjanghyeog.knowledgeos.visual.domain.VisualGraphic
                                        .Keyframe(0, 0, ""),
                                new com.imjanghyeog.knowledgeos.visual.domain.VisualGraphic
                                        .Keyframe(1000, 1000000, ""),
                                new com.imjanghyeog.knowledgeos.visual.domain.VisualGraphic
                                        .Keyframe(2000, 0, "")),
                        "STEP",
                        "HORIZONTAL");
        assertThatThrownBy(
                        () ->
                                renderer.render(
                                        new VisualScene(
                                                "scene",
                                                1080,
                                                1920,
                                                2000,
                                                List.of(),
                                                List.of(),
                                                List.of(),
                                                List.of(graphic))))
                .isInstanceOf(VisualExplanationException.class);
    }

    @Test
    void centersSemanticLabelsWithinTheirBoxAndPreservesPlainText() throws Exception {
        var node =
                new VisualElement(
                        "private",
                        VisualElementType.SEMANTIC_NODE,
                        "한글",
                        100,
                        200,
                        260,
                        240,
                        1,
                        false,
                        false);
        String svg = renderer.render(scene(List.of(node), List.of()));
        assertThat(svg).contains("<tspan x=\"230\" y=\"334\">한글</tspan>");
        assertThat(SafeVisualSvgRenderer.VERSION).isEqualTo("svg-motion-v12");
        var text =
                new VisualElement(
                        "plain", VisualElementType.TEXT, "한글", 100, 200, 260, 240, 1, false, false);
        assertThat(renderer.render(scene(List.of(text), List.of())))
                .contains("<tspan x=\"104\" y=\"236\">한글</tspan>");
    }

    @Test
    void shrinksLongWordsInsteadOfBreakingThemAcrossLines() throws Exception {
        String content = "WebSocket\u00a0애플리케이션 준비 상태";
        var label =
                new VisualElement(
                        "label",
                        VisualElementType.SEMANTIC_NODE,
                        content,
                        100,
                        200,
                        200,
                        240,
                        0,
                        false,
                        false);
        String svg = renderer.render(scene(List.of(label), List.of()));
        var xml =
                DocumentBuilderFactory.newInstance()
                        .newDocumentBuilder()
                        .parse(new InputSource(new StringReader(svg)));
        var lines = xml.getElementsByTagName("tspan");
        StringBuilder joined = new StringBuilder();
        for (int i = 0; i < lines.getLength(); i++) {
            joined.append(lines.item(i).getTextContent());
        }
        assertThat(joined.toString()).isEqualTo(content);
        assertThat(svg).contains("WebSocket", "애플리케이션");
        assertThat(svg).doesNotContain(">WebSock</tspan>", ">애플리케</tspan>");
    }

    @Test
    void symbolRunsUseConservativeWidthAndRejectUnfitTokens() {
        var label =
                new VisualElement(
                        "label",
                        VisualElementType.SEMANTIC_NODE,
                        "=".repeat(32),
                        100,
                        200,
                        260,
                        240,
                        0,
                        false,
                        false);
        assertThat(renderer.render(scene(List.of(label), List.of()))).contains("font-size=\"10\"");
    }

    @Test
    void technicalSymbolsHaveDistinctSafeGeometryAndEscapedEditableLabels() throws Exception {
        var codec = new com.imjanghyeog.knowledgeos.visual.persistence.VisualProjectJsonCodec();
        for (var type :
                List.of(
                        VisualElementType.BROWSER,
                        VisualElementType.SERVER,
                        VisualElementType.DATABASE,
                        VisualElementType.COOKIE)) {
            var icon =
                    new VisualElement(
                            "PRIVATE_ICON",
                            type,
                            "한글 <script> & label",
                            100,
                            300,
                            500,
                            400,
                            0,
                            false,
                            false);
            var project =
                    new com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationProject(
                            1,
                            java.util.UUID.randomUUID(),
                            List.of(scene(List.of(icon), List.of())));
            assertThat(codec.decode(codec.encode(project))).isEqualTo(project);
            String svg = renderer.render(project.scenes().getFirst());
            var xml =
                    DocumentBuilderFactory.newInstance()
                            .newDocumentBuilder()
                            .parse(new InputSource(new StringReader(svg)));
            assertThat(xml.getElementsByTagName("script").getLength()).isZero();
            assertThat(svg).contains("stroke-linejoin=\"round\"", "&lt;script&gt;");
            assertThat(svg).doesNotContain("PRIVATE_ICON", "href=", "<script", "foreignObject");
            var hidden =
                    new VisualElement(
                            "PRIVATE_ICON",
                            type,
                            "HIDDEN_MARKER",
                            100,
                            300,
                            500,
                            400,
                            0,
                            false,
                            true);
            assertThat(renderer.render(scene(List.of(hidden), List.of())))
                    .doesNotContain("HIDDEN_MARKER", "stroke-linejoin");
        }
    }

    @Test
    void escapesMarkupAndRendersOnlyWhitelistedElementsWithoutPrivateIdentifiers()
            throws Exception {
        String content = "한글 <script>alert('x')</script> & \" hello 😀";
        String svg =
                renderer.render(
                        scene(List.of(element("PRIVATE_ELEMENT_ID", content, false)), List.of()));
        var factory = DocumentBuilderFactory.newInstance();
        factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        var document = factory.newDocumentBuilder().parse(new InputSource(new StringReader(svg)));
        assertThat(document.getElementsByTagName("script").getLength()).isZero();
        assertThat(document.getElementsByTagName("text").item(0).getTextContent())
                .isEqualTo(content);
        assertThat(svg)
                .doesNotContain(
                        "PRIVATE_SCENE_ID",
                        "PRIVATE_ELEMENT_ID",
                        "foreignObject",
                        "<script",
                        "href=",
                        "style=",
                        "locked");
        assertThat(svg).contains("width=\"1080\"", "height=\"1920\"");
        assertThat(
                        renderer.render(
                                scene(
                                        List.of(element("PRIVATE_ELEMENT_ID", content, false)),
                                        List.of())))
                .isEqualTo(svg);
    }

    @Test
    void hiddenContentAndConnectionsAreNeverRendered() {
        var visible = element("v", "Visible", false);
        var hidden = element("h", "SECRET_TEXT", true);
        String svg =
                renderer.render(
                        scene(
                                List.of(visible, hidden),
                                List.of(new VisualConnection("PRIVATE_EDGE", "v", "h"))));
        assertThat(svg).contains("Visible").doesNotContain("SECRET_TEXT", "PRIVATE_EDGE", "<line");
    }

    @Test
    void visibleLimitsAndXmlInvalidCharactersFailClosedWithoutSilentTruncation() {
        for (String content :
                List.of("x".repeat(501), "nul\u0000text", "isolated\ud800", "control\u000b")) {
            assertThatThrownBy(
                            () ->
                                    renderer.render(
                                            scene(
                                                    List.of(element("x", content, false)),
                                                    List.of())))
                    .isInstanceOf(VisualExplanationException.class);
        }
        List<VisualElement> tooMany =
                java.util.stream.IntStream.range(0, 101)
                        .mapToObj(i -> element("id" + i, "a", false))
                        .toList();
        assertThatThrownBy(() -> renderer.render(scene(tooMany, List.of())))
                .isInstanceOf(VisualExplanationException.class);
        var nodes = List.of(element("a", "one", false), element("b", "two", false));
        var edges =
                java.util.stream.IntStream.range(0, 101)
                        .mapToObj(i -> new VisualConnection("e" + i, "a", "b"))
                        .toList();
        assertThatThrownBy(() -> renderer.render(scene(nodes, edges)))
                .isInstanceOf(VisualExplanationException.class);
    }

    @Test
    void longKoreanAndEmojiTextWrapsWithoutLosingCodePointsAndTooSmallBoundsReject()
            throws Exception {
        String text = "한글😀 ".repeat(50);
        String svg = renderer.render(scene(List.of(element("x", text, false)), List.of()));
        var factory = DocumentBuilderFactory.newInstance();
        factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        var document = factory.newDocumentBuilder().parse(new InputSource(new StringReader(svg)));
        assertThat(document.getElementsByTagName("text").item(0).getTextContent()).isEqualTo(text);
        assertThatThrownBy(
                        () ->
                                renderer.render(
                                        scene(
                                                List.of(
                                                        element(
                                                                "unbroken",
                                                                "한글😀".repeat(50),
                                                                false)),
                                                List.of())))
                .isInstanceOf(VisualExplanationException.class);
        var tiny =
                new VisualElement(
                        "tiny", VisualElementType.TEXT, "some text", 0, 0, 1, 1, 0, false, false);
        assertThatThrownBy(() -> renderer.render(scene(List.of(tiny), List.of())))
                .isInstanceOf(VisualExplanationException.class);
    }

    @Test
    void connectorEndsOutsideTargetBoundsAndRejectsOverlappingOrSelfTargets() {
        var left =
                new VisualElement(
                        "left",
                        VisualElementType.SEMANTIC_NODE,
                        "Browser",
                        100,
                        100,
                        200,
                        120,
                        0,
                        false,
                        false);
        var right =
                new VisualElement(
                        "right",
                        VisualElementType.SEMANTIC_NODE,
                        "Server",
                        700,
                        100,
                        200,
                        120,
                        0,
                        false,
                        false);
        String svg =
                renderer.render(
                        scene(
                                List.of(left, right),
                                List.of(new VisualConnection("edge", "left", "right"))));
        assertThat(svg).contains("<line x1=\"304\" y1=\"160\" x2=\"692\" y2=\"160\"");
        assertThat(svg).contains("markerUnits=\"userSpaceOnUse\"");
        assertThatThrownBy(
                        () ->
                                renderer.render(
                                        scene(
                                                List.of(left),
                                                List.of(
                                                        new VisualConnection(
                                                                "self", "left", "left")))))
                .isInstanceOf(VisualExplanationException.class);
    }

    @Test
    void explicitShapeLabelsArePreservedAndEscapedWithoutPrivateIdFallback() throws Exception {
        String label = "\uD55C\uAE00 <script>alert('shape')</script> & label";
        var shape =
                new VisualElement(
                        "SECRET_SHAPE_ID",
                        VisualElementType.SHAPE,
                        label,
                        10,
                        20,
                        900,
                        900,
                        0,
                        false,
                        false);
        String svg = renderer.render(scene(List.of(shape), List.of()));
        var factory = DocumentBuilderFactory.newInstance();
        factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        var xml = factory.newDocumentBuilder().parse(new InputSource(new StringReader(svg)));
        assertThat(xml.getElementsByTagName("text").item(0).getTextContent()).isEqualTo(label);
        assertThat(xml.getElementsByTagName("script").getLength()).isZero();
        assertThat(svg).doesNotContain("SECRET_SHAPE_ID");
        for (String content : new String[] {null, "", "   "}) {
            var empty =
                    new VisualElement(
                            "SECRET_EMPTY_ID",
                            VisualElementType.SHAPE,
                            content,
                            10,
                            20,
                            200,
                            100,
                            0,
                            false,
                            false);
            assertThat(renderer.render(scene(List.of(empty), List.of())))
                    .contains("<rect")
                    .doesNotContain("<text", "SECRET_EMPTY_ID");
        }
    }

    @Test
    void shapeLabelsUseTheSameTextSizeXmlAndLayoutLimits() {
        for (String content : List.of("x".repeat(501), "bad\u0000label")) {
            var shape =
                    new VisualElement(
                            "shape",
                            VisualElementType.SHAPE,
                            content,
                            10,
                            20,
                            900,
                            900,
                            0,
                            false,
                            false);
            assertThatThrownBy(() -> renderer.render(scene(List.of(shape), List.of())))
                    .isInstanceOf(VisualExplanationException.class);
        }
        var small =
                new VisualElement(
                        "shape", VisualElementType.SHAPE, "Label", 0, 0, 1, 1, 0, false, false);
        assertThatThrownBy(() -> renderer.render(scene(List.of(small), List.of())))
                .isInstanceOf(VisualExplanationException.class);
    }

    @Test
    void outputByteLimitRejectsExpandingEscapes() {
        String worst = "&".repeat(500);
        var elements =
                java.util.stream.IntStream.range(0, 100)
                        .mapToObj(i -> element("id" + i, worst, false))
                        .toList();
        assertThatThrownBy(() -> renderer.render(scene(elements, List.of())))
                .isInstanceOf(VisualExplanationException.class);
    }
}
