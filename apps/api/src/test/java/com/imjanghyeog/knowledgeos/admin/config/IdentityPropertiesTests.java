package com.imjanghyeog.knowledgeos.admin.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.net.URI;

import com.imjanghyeog.knowledgeos.LocalOwnerTestCredentials;
import org.junit.jupiter.api.Test;

class IdentityPropertiesTests {
    @Test
    void missingOrWeakHashFailsWithoutIncludingValue() {
        for (String hash :
                new String[] {
                    null, "plaintext-secret", LocalOwnerTestCredentials.HASH.replace("$12$", "$04$")
                }) {
            assertThatThrownBy(() -> properties("123456", "https://knowledge.example.test", hash))
                    .isInstanceOf(IllegalArgumentException.class)
                    .hasMessageContaining("requires BCrypt cost 12 to 16")
                    .hasMessageNotContaining("plaintext-secret");
        }
    }

    @Test
    void stableNumericOwnerIdRequired() {
        for (String id : new String[] {"owner", "1".repeat(33), "", "0", "0".repeat(32)}) {
            assertThatThrownBy(
                            () ->
                                    properties(
                                            id,
                                            "https://knowledge.example.test",
                                            LocalOwnerTestCredentials.HASH))
                    .isInstanceOf(IllegalArgumentException.class);
        }
    }

    @Test
    void applicationBaseUrlPathIsRejected() {
        assertThatThrownBy(
                        () ->
                                properties(
                                        "123456",
                                        "https://knowledge.example.test/prefix",
                                        LocalOwnerTestCredentials.HASH))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("without a path");
    }

    @Test
    void baseOriginNormalizedAndHashRedacted() {
        IdentityProperties properties =
                properties(
                        "123456",
                        "https://knowledge.example.test/",
                        LocalOwnerTestCredentials.HASH);
        assertThat(properties.applicationBaseUrl())
                .isEqualTo(URI.create("https://knowledge.example.test"));
        assertThat(properties.toString()).doesNotContain(LocalOwnerTestCredentials.HASH);
    }

    private static IdentityProperties properties(String id, String base, String hash) {
        return new IdentityProperties(id, URI.create(base), hash);
    }
}
