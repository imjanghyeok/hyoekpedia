package com.imjanghyeog.knowledgeos.visual.web;

import com.imjanghyeog.knowledgeos.shared.web.CorrelationIdFilter;
import com.imjanghyeog.knowledgeos.visual.web.VisualProjectApiModels.ErrorResponse;
import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationErrorCode;
import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationException;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@RestControllerAdvice(basePackageClasses = VisualProjectWorkspaceController.class)
public class VisualProjectExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(VisualProjectExceptionHandler.class);

    @ExceptionHandler(VisualExplanationException.class)
    ResponseEntity<ErrorResponse> visualProjectFailure(
            VisualExplanationException exception, HttpServletRequest request) {
        HttpStatus status =
                switch (exception.code()) {
                    case PROJECT_NOT_FOUND -> HttpStatus.NOT_FOUND;
                    case STALE_PROJECT_REVISION -> HttpStatus.CONFLICT;
                    default -> HttpStatus.BAD_REQUEST;
                };
        return error(status, exception.code(), request);
    }

    @ExceptionHandler({
        HttpMessageNotReadableException.class,
        MethodArgumentTypeMismatchException.class
    })
    ResponseEntity<ErrorResponse> invalidRequest(HttpServletRequest request) {
        return error(HttpStatus.BAD_REQUEST, VisualExplanationErrorCode.INVALID_STRUCTURE, request);
    }

    private static ResponseEntity<ErrorResponse> error(
            HttpStatus status, VisualExplanationErrorCode code, HttpServletRequest request) {
        String correlationId =
                String.valueOf(request.getAttribute(CorrelationIdFilter.REQUEST_ATTRIBUTE));
        log.warn(
                "visual-project.request outcome=rejected code={} correlationId={}",
                code,
                correlationId);
        return ResponseEntity.status(status)
                .cacheControl(CacheControl.noStore())
                .body(new ErrorResponse(code.name(), correlationId));
    }
}
