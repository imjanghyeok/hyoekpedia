package com.imjanghyeog.knowledgeos.article.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.util.Arrays;
import java.util.UUID;

import javax.imageio.ImageIO;

import com.imjanghyeog.knowledgeos.article.application.SafeMarkdownRenderer;
import org.junit.jupiter.api.Test;

class ImageNormalizerTests {
    @Test
    void reencodesPngAndJpegWithoutTrailingPayload() throws Exception {
        for (String format : new String[] {"png", "jpeg"}) {
            byte[] encoded = encoded(2, 2, format);
            byte[] withPayload = Arrays.copyOf(encoded, encoded.length + 20);
            Arrays.fill(withPayload, encoded.length, withPayload.length, (byte) 77);
            var normalized =
                    ImageNormalizer.normalize(withPayload, "image/" + format, "image." + format);
            assertThat(normalized.width()).isEqualTo(2);
            assertThat(new String(normalized.bytes(), java.nio.charset.StandardCharsets.ISO_8859_1))
                    .doesNotContain("MMMMMMMM");
            assertThat(
                            ImageIO.read(new java.io.ByteArrayInputStream(normalized.bytes()))
                                    .getHeight())
                    .isEqualTo(2);
        }
    }

    @Test
    void rejectsDimensionsBeforeFullDecodeAndMalformedOrMismatchedContent() throws Exception {
        assertThatThrownBy(
                        () ->
                                ImageNormalizer.normalize(
                                        encoded(4097, 1, "png"), "image/png", "large.png"))
                .isInstanceOf(AssetException.class)
                .hasMessage("ASSET_LIMIT_EXCEEDED");
        assertThatThrownBy(
                        () ->
                                ImageNormalizer.normalize(
                                        encoded(4000, 3100, "png"), "image/png", "large.png"))
                .isInstanceOf(AssetException.class)
                .hasMessage("ASSET_LIMIT_EXCEEDED");
        assertThatThrownBy(
                        () ->
                                ImageNormalizer.normalize(
                                        new byte[] {(byte) 255, (byte) 216, (byte) 255},
                                        "image/jpeg",
                                        "broken.jpg"))
                .isInstanceOf(AssetException.class)
                .hasMessage("ASSET_INVALID_IMAGE");
        byte[] jpeg = encoded(2, 2, "jpeg");
        assertThatThrownBy(
                        () ->
                                ImageNormalizer.normalize(
                                        Arrays.copyOf(jpeg, jpeg.length - 10),
                                        "image/jpeg",
                                        "truncated.jpg"))
                .isInstanceOf(AssetException.class)
                .hasMessage("ASSET_INVALID_IMAGE");
        assertThatThrownBy(
                        () ->
                                ImageNormalizer.normalize(
                                        encoded(2, 2, "png"), "image/png", "disguised.svg"))
                .isInstanceOf(AssetException.class)
                .hasMessage("ASSET_INVALID_IMAGE");
    }

    @Test
    void onlyParsedManagedImagesRenderAndReferencesExcludeCodeAndLinks() {
        UUID id = UUID.randomUUID();
        String image = "![safe <alt>](asset:" + id + ")";
        String code =
                "```md\n![code](asset:"
                        + UUID.randomUUID()
                        + ")\n```\n\n[link](asset:"
                        + UUID.randomUUID()
                        + ")";
        String unsafe =
                "\n\n![remote](https://example.com/a.png) ![data](data:image/png;base64,x) <img src='/evil'>";
        assertThat(ManagedImageReferences.extract(image + "\n\n" + code)).containsExactly(id);
        SafeMarkdownRenderer renderer = new SafeMarkdownRenderer();
        assertThat(renderer.render(image + unsafe).html())
                .contains("/api/public/assets/" + id)
                .doesNotContain("src=\"https:", "src=\"data:", "src=\"/evil");
        assertThat(renderer.renderWorkspace(image).html())
                .contains("/api/workspace/assets/" + id)
                .doesNotContain("/api/public/assets/");
    }

    private byte[] encoded(int width, int height, String format) throws Exception {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB), format, bytes);
        return bytes.toByteArray();
    }
}
