package com.imjanghyeog.knowledgeos.article.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.imjanghyeog.knowledgeos.article.application.ContentException;
import org.junit.jupiter.api.Test;

class TagNameTests {

    @Test
    void normalizesCompatibilityCaseAndUnicodeSpacesWithoutLosingDisplayCase() {
        TagName name = TagName.from("  ＰｏｓｔｇｒｅＳＱＬ\u00a0  운영  ");
        assertThat(name.displayName()).isEqualTo("PostgreSQL 운영");
        assertThat(name.normalizedName()).isEqualTo(TagName.from("postgresql 운영").normalizedName());
        assertThat(TagName.from("한글").normalizedName()).isEqualTo("한글");
    }

    @Test
    void boundsBothDisplayAndExpandedLowercaseKeys() {
        assertThat(TagName.from("a".repeat(48)).displayName()).hasSize(48);
        assertThat(TagName.from("😀".repeat(24)).displayName()).hasSize(48);
        assertThatThrownBy(() -> TagName.from("a".repeat(49))).isInstanceOf(ContentException.class);
        // U+0130 lowercases to two UTF-16 units with Locale.ROOT.
        assertThatThrownBy(() -> TagName.from("İ".repeat(25))).isInstanceOf(ContentException.class);
    }

    @Test
    void rejectsMissingControlAndMalformedUtf16WithoutEchoingInput() {
        for (String value :
                new String[] {null, "", "\u00a0 ", "private\u0000tag", "line\ntag", "\ud800"}) {
            assertThatThrownBy(() -> TagName.from(value))
                    .isInstanceOf(ContentException.class)
                    .hasMessage("Invalid tag name");
        }
    }
}
