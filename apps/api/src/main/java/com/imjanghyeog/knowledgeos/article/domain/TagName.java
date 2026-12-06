package com.imjanghyeog.knowledgeos.article.domain;

import java.text.Normalizer;
import java.util.Locale;
import java.util.regex.Pattern;

import com.imjanghyeog.knowledgeos.article.application.ContentErrorCode;
import com.imjanghyeog.knowledgeos.article.application.ContentException;

/** A human label and its database uniqueness key; identity uses normalizedName. */
public final class TagName {

    public static final int MAX_LENGTH = 48;
    private static final Pattern WHITESPACE =
            Pattern.compile("\\s+", Pattern.UNICODE_CHARACTER_CLASS);
    private final String displayName;
    private final String normalizedName;

    private TagName(String displayName) {
        this.displayName = displayName;
        this.normalizedName = displayName.toLowerCase(Locale.ROOT);
    }

    public static TagName from(String input) {
        if (input == null
                || input.length() > 1000
                || input.codePoints().anyMatch(TagName::invalidCharacter)) {
            throw invalidName();
        }
        String display =
                WHITESPACE
                        .matcher(Normalizer.normalize(input, Normalizer.Form.NFKC))
                        .replaceAll(" ")
                        .strip();
        if (display.isEmpty() || display.length() > MAX_LENGTH) {
            throw invalidName();
        }
        TagName result = new TagName(display);
        if (result.normalizedName.length() > MAX_LENGTH) {
            throw invalidName();
        }
        return result;
    }

    private static boolean invalidCharacter(int codePoint) {
        return Character.isISOControl(codePoint)
                || Character.getType(codePoint) == Character.SURROGATE;
    }

    private static ContentException invalidName() {
        return new ContentException(
                ContentErrorCode.DOCUMENT_VALIDATION_FAILED, "Invalid tag name");
    }

    public String displayName() {
        return displayName;
    }

    public String normalizedName() {
        return normalizedName;
    }
}
