package com.imjanghyeog.knowledgeos.article.web;

import static org.assertj.core.api.Assertions.assertThat;

import com.imjanghyeog.knowledgeos.shared.web.CorrelationIdFilter;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockHttpServletRequest;

class ContentExceptionHandlerTests {

    @Test
    void optimisticLockFailureUsesTheStableStaleRevisionContract() {
        ContentExceptionHandler handler = new ContentExceptionHandler();
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setAttribute(CorrelationIdFilter.REQUEST_ATTRIBUTE, "concurrent-update-test");

        var response = handler.concurrentUpdate(request);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(response.getHeaders().getCacheControl()).isEqualTo("no-store");
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().code()).isEqualTo("STALE_DOCUMENT_REVISION");
        assertThat(response.getBody().correlationId()).isEqualTo("concurrent-update-test");
    }
}
