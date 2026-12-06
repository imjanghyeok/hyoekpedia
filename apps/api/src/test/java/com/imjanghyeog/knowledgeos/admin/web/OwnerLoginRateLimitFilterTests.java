package com.imjanghyeog.knowledgeos.admin.web;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class OwnerLoginRateLimitFilterTests {
    @Test
    void fifthFailureExhaustsBudgetRegardlessOfHeadersAndWindowExpires() throws Exception {
        MutableClock clock = new MutableClock();
        OwnerLoginRateLimitFilter filter = new OwnerLoginRateLimitFilter(clock);
        for (int i = 0; i < 5; i++) {
            assertThat(attempt(filter, 401).getStatus()).isEqualTo(401);
        }
        MockHttpServletResponse denied = attempt(filter, 204);
        assertThat(denied.getStatus()).isEqualTo(429);
        assertThat(denied.getHeader("Retry-After")).isEqualTo("300");
        assertThat(denied.getHeader("Cache-Control")).isEqualTo("no-store");
        clock.now = clock.now.plusSeconds(300);
        assertThat(attempt(filter, 204).getStatus()).isEqualTo(204);
    }

    @Test
    void successfulLoginClearsFailureHistory() throws Exception {
        OwnerLoginRateLimitFilter filter = new OwnerLoginRateLimitFilter();
        for (int i = 0; i < 4; i++) {
            attempt(filter, 401);
        }
        assertThat(attempt(filter, 204).getStatus()).isEqualTo(204);
        for (int i = 0; i < 5; i++) {
            assertThat(attempt(filter, 401).getStatus()).isEqualTo(401);
        }
        assertThat(attempt(filter, 204).getStatus()).isEqualTo(429);
    }

    private static MockHttpServletResponse attempt(OwnerLoginRateLimitFilter filter, int status)
            throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/owner/session");
        request.addHeader("X-Forwarded-For", java.util.UUID.randomUUID().toString());
        MockHttpServletResponse response = new MockHttpServletResponse();
        filter.doFilter(
                request, response, (req, res) -> ((MockHttpServletResponse) res).setStatus(status));
        return response;
    }

    private static final class MutableClock extends Clock {
        private Instant now = Instant.parse("2026-01-01T00:00:00Z");

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }
}
