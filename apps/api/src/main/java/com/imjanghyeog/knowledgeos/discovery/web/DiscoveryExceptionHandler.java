package com.imjanghyeog.knowledgeos.discovery.web;

import com.imjanghyeog.knowledgeos.discovery.domain.DiscoveryInputException;
import com.imjanghyeog.knowledgeos.shared.web.CorrelationIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@RestControllerAdvice(basePackageClasses = PublicKnowledgeGraphController.class)
class DiscoveryExceptionHandler {

    @ExceptionHandler(DiscoveryInputException.class)
    ResponseEntity<ErrorResponse> invalidFilter(HttpServletRequest request) {
        return badRequest("PUBLICATION_VALIDATION_FAILED", request);
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    ResponseEntity<ErrorResponse> invalidParameter(HttpServletRequest request) {
        return badRequest("DOCUMENT_VALIDATION_FAILED", request);
    }

    private static ResponseEntity<ErrorResponse> badRequest(
            String code, HttpServletRequest request) {
        return ResponseEntity.badRequest()
                .cacheControl(CacheControl.noStore())
                .body(
                        new ErrorResponse(
                                code,
                                String.valueOf(
                                        request.getAttribute(
                                                CorrelationIdFilter.REQUEST_ATTRIBUTE))));
    }

    record ErrorResponse(String code, String correlationId) {}
}
