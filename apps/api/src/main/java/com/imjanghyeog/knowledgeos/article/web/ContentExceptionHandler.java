package com.imjanghyeog.knowledgeos.article.web;

import com.imjanghyeog.knowledgeos.article.web.DocumentApiModels.ErrorResponse;
import com.imjanghyeog.knowledgeos.article.application.ContentErrorCode;
import com.imjanghyeog.knowledgeos.article.application.ContentException;
import com.imjanghyeog.knowledgeos.shared.web.CorrelationIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@RestControllerAdvice(basePackageClasses = DocumentWorkspaceController.class)
@org.springframework.core.annotation.Order(org.springframework.core.Ordered.LOWEST_PRECEDENCE)
public class ContentExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(ContentExceptionHandler.class);

    @ExceptionHandler(ContentException.class)
    ResponseEntity<ErrorResponse> contentFailure(
            ContentException exception, HttpServletRequest request) {
        HttpStatus status =
                switch (exception.code()) {
                    case DOCUMENT_NOT_FOUND, PUBLIC_DOCUMENT_NOT_FOUND -> HttpStatus.NOT_FOUND;
                    case DOCUMENT_RELATION_CYCLE,
                            PUBLICATION_STATE_INVALID,
                            SLUG_ALREADY_EXISTS,
                            DOCUMENT_ARCHIVED,
                            DOCUMENT_TRANSITION_INVALID,
                            STALE_DOCUMENT_REVISION ->
                            HttpStatus.CONFLICT;
                    default -> HttpStatus.BAD_REQUEST;
                };
        return error(status, exception.code(), request);
    }

    @ExceptionHandler(OptimisticLockingFailureException.class)
    ResponseEntity<ErrorResponse> concurrentUpdate(HttpServletRequest request) {
        return error(HttpStatus.CONFLICT, ContentErrorCode.STALE_DOCUMENT_REVISION, request);
    }

    @ExceptionHandler({
        HttpMessageNotReadableException.class,
        MethodArgumentTypeMismatchException.class
    })
    ResponseEntity<ErrorResponse> invalidRequest(HttpServletRequest request) {
        return error(HttpStatus.BAD_REQUEST, ContentErrorCode.DOCUMENT_VALIDATION_FAILED, request);
    }

    private static ResponseEntity<ErrorResponse> error(
            HttpStatus status, ContentErrorCode code, HttpServletRequest request) {
        String correlationId =
                String.valueOf(request.getAttribute(CorrelationIdFilter.REQUEST_ATTRIBUTE));
        log.warn("content.request outcome=rejected code={} correlationId={}", code, correlationId);
        return ResponseEntity.status(status)
                .cacheControl(CacheControl.noStore())
                .body(new ErrorResponse(code.name(), correlationId));
    }
}
