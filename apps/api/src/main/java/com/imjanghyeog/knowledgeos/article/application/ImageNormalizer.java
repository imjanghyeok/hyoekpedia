package com.imjanghyeog.knowledgeos.article.application;

import static com.imjanghyeog.knowledgeos.article.application.AssetException.Code.ASSET_INVALID_IMAGE;
import static com.imjanghyeog.knowledgeos.article.application.AssetException.Code.ASSET_LIMIT_EXCEEDED;

import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Iterator;
import java.util.Locale;

import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.MemoryCacheImageInputStream;

/** Reads dimensions before raster allocation, then discards metadata by writing a fresh image. */
public final class ImageNormalizer {
    public static final int MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

    private ImageNormalizer() {}

    public static NormalizedImage normalize(byte[] input, String contentType, String filename) {
        if (input.length == 0) {
            throw new AssetException(ASSET_INVALID_IMAGE);
        }
        if (input.length > MAX_UPLOAD_BYTES) {
            throw new AssetException(ASSET_LIMIT_EXCEEDED);
        }
        boolean png =
                input.length >= 8
                        && input[0] == (byte) 137
                        && input[1] == 80
                        && input[2] == 78
                        && input[3] == 71
                        && input[4] == 13
                        && input[5] == 10
                        && input[6] == 26
                        && input[7] == 10;
        boolean jpeg =
                input.length >= 3
                        && input[0] == (byte) 255
                        && input[1] == (byte) 216
                        && input[2] == (byte) 255;
        String expectedType = png ? "image/png" : jpeg ? "image/jpeg" : "";
        String name = filename == null ? "" : filename.toLowerCase(Locale.ROOT);
        if (!expectedType.equals(contentType)
                || !(png && name.endsWith(".png")
                        || jpeg && (name.endsWith(".jpg") || name.endsWith(".jpeg")))) {
            throw new AssetException(ASSET_INVALID_IMAGE);
        }
        try (var stream = new MemoryCacheImageInputStream(new ByteArrayInputStream(input))) {
            Iterator<ImageReader> readers = ImageIO.getImageReaders(stream);
            if (!readers.hasNext()) {
                throw new AssetException(ASSET_INVALID_IMAGE);
            }
            ImageReader reader = readers.next();
            try {
                var warned = new java.util.concurrent.atomic.AtomicBoolean();
                reader.addIIOReadWarningListener((source, warning) -> warned.set(true));
                reader.setInput(stream, true, true);
                int width = reader.getWidth(0);
                int height = reader.getHeight(0);
                if (width < 1
                        || height < 1
                        || width > 4096
                        || height > 4096
                        || (long) width * height > 12000000) {
                    throw new AssetException(ASSET_LIMIT_EXCEEDED);
                }
                BufferedImage decoded = reader.read(0);
                if (decoded == null || warned.get()) {
                    throw new AssetException(ASSET_INVALID_IMAGE);
                }
                BufferedImage clean =
                        new BufferedImage(
                                width,
                                height,
                                png ? BufferedImage.TYPE_INT_ARGB : BufferedImage.TYPE_INT_RGB);
                Graphics2D graphics = clean.createGraphics();
                try {
                    graphics.drawImage(decoded, 0, 0, null);
                } finally {
                    graphics.dispose();
                }
                ByteArrayOutputStream output = new ByteArrayOutputStream();
                if (!ImageIO.write(clean, png ? "png" : "jpeg", output)) {
                    throw new AssetException(ASSET_INVALID_IMAGE);
                }
                if (output.size() > 8 * 1024 * 1024) {
                    throw new AssetException(ASSET_LIMIT_EXCEEDED);
                }
                return new NormalizedImage(output.toByteArray(), expectedType, width, height);
            } finally {
                reader.dispose();
            }
        } catch (IOException | IllegalArgumentException exception) {
            throw new AssetException(ASSET_INVALID_IMAGE);
        }
    }

    public record NormalizedImage(byte[] bytes, String contentType, int width, int height) {}
}
