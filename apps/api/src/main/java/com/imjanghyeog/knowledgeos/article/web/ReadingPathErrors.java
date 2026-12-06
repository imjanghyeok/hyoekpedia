package com.imjanghyeog.knowledgeos.article.web;

import com.imjanghyeog.knowledgeos.article.application.ReadingPathFailure;

import java.util.Map;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@RestControllerAdvice(assignableTypes = ReadingPathController.class)
public class ReadingPathErrors {
    @ExceptionHandler(ReadingPathFailure.class)
    public ResponseEntity<Map<String, String>> failure(ReadingPathFailure error) {
        return ResponseEntity.status(error.status())
                .cacheControl(CacheControl.noStore())
                .body(Map.of("code", error.code()));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<Map<String, String>> conflict() {
        return failure(new ReadingPathFailure(409, "READING_PATH_CONFLICT"));
    }

    @ExceptionHandler({
        HttpMessageNotReadableException.class,
        MethodArgumentTypeMismatchException.class
    })
    public ResponseEntity<Map<String, String>> invalid() {
        return failure(new ReadingPathFailure(400, "READING_PATH_VALIDATION_FAILED"));
    }
}
