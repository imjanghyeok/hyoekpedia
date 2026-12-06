package com.imjanghyeog.knowledgeos.article.web;

import com.imjanghyeog.knowledgeos.article.application.AssetException;
import com.imjanghyeog.knowledgeos.shared.web.CorrelationIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

/** Global because asset-reference validation also runs inside content/publication commands. */
@RestControllerAdvice
public class AssetExceptionHandler {
    @ExceptionHandler(AssetException.class)
    public ResponseEntity<ErrorResponse> rejected(
            AssetException exception, HttpServletRequest request) {
        HttpStatus status =
                switch (exception.code()) {
                    case ASSET_NOT_FOUND -> HttpStatus.NOT_FOUND;
                    case ASSET_IN_USE -> HttpStatus.CONFLICT;
                    case ASSET_LIMIT_EXCEEDED -> HttpStatus.PAYLOAD_TOO_LARGE;
                    default -> HttpStatus.BAD_REQUEST;
                };
        return ResponseEntity.status(status)
                .cacheControl(CacheControl.noStore())
                .body(new ErrorResponse(exception.code().name(), correlation(request)));
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<ErrorResponse> oversized(HttpServletRequest request) {
        return rejected(new AssetException(AssetException.Code.ASSET_LIMIT_EXCEEDED), request);
    }

    private static String correlation(HttpServletRequest request) {
        return String.valueOf(request.getAttribute(CorrelationIdFilter.REQUEST_ATTRIBUTE));
    }

    public record ErrorResponse(String code, String correlationId) {}
}
