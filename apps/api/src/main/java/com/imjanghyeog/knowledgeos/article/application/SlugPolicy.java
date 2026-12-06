package com.imjanghyeog.knowledgeos.article.application;

import static com.imjanghyeog.knowledgeos.article.application.ContentErrorCode.PUBLICATION_VALIDATION_FAILED;

import java.util.regex.Pattern;

import com.imjanghyeog.knowledgeos.article.application.ContentException;
import com.imjanghyeog.knowledgeos.article.domain.DocumentAggregate;
import org.springframework.stereotype.Component;

@Component
public class SlugPolicy {

    private static final Pattern VALID_SLUG = Pattern.compile("[a-z0-9]+(?:-[a-z0-9]+)*");

    public String validate(String value) {
        if (value == null || value.isBlank()) {
            throw new ContentException(
                    PUBLICATION_VALIDATION_FAILED, "A publication slug is required");
        }
        if (value.length() > DocumentAggregate.SLUG_MAX_LENGTH
                || !VALID_SLUG.matcher(value).matches()) {
            throw new ContentException(
                    PUBLICATION_VALIDATION_FAILED,
                    "A slug must use lowercase ASCII letters, digits, and single hyphens");
        }
        return value;
    }
}
