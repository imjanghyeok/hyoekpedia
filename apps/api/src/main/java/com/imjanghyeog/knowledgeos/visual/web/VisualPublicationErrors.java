package com.imjanghyeog.knowledgeos.visual.web;

import com.imjanghyeog.knowledgeos.visual.domain.VisualPublicationFailure;

import com.imjanghyeog.knowledgeos.shared.web.CorrelationIdFilter;
import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationException;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@RestControllerAdvice(basePackageClasses = VisualPublicationController.class)
public class VisualPublicationErrors {
    @ExceptionHandler(VisualPublicationFailure.class)
    ResponseEntity<Error> failure(VisualPublicationFailure failure, HttpServletRequest request) {
        return error(failure.status(), failure.code(), request);
    }

    @ExceptionHandler(VisualExplanationException.class)
    ResponseEntity<Error> visual(VisualExplanationException failure, HttpServletRequest request) {
        String code = failure.code().name();
        return error(
                code.equals("PROJECT_NOT_FOUND")
                        ? 404
                        : code.equals("STALE_PROJECT_REVISION") ? 409 : 400,
                code,
                request);
    }

    @ExceptionHandler({
        HttpMessageNotReadableException.class,
        MethodArgumentTypeMismatchException.class
    })
    ResponseEntity<Error> invalid(HttpServletRequest request) {
        return error(400, "VISUAL_PUBLICATION_INVALID", request);
    }

    private static ResponseEntity<Error> error(
            int status, String code, HttpServletRequest request) {
        return ResponseEntity.status(status)
                .cacheControl(CacheControl.noStore())
                .body(
                        new Error(
                                code,
                                String.valueOf(
                                        request.getAttribute(
                                                CorrelationIdFilter.REQUEST_ATTRIBUTE))));
    }

    public record Error(String code, String correlationId) {}
}
