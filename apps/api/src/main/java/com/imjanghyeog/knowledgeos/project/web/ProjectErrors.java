package com.imjanghyeog.knowledgeos.project.web;

import com.imjanghyeog.knowledgeos.project.domain.ProjectFailure;

import java.util.Map;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@RestControllerAdvice(basePackageClasses = ProjectController.class)
public class ProjectErrors {

    @ExceptionHandler(ProjectFailure.class)
    public ResponseEntity<Map<String, String>> failure(ProjectFailure error) {
        return ResponseEntity.status(error.status())
                .cacheControl(CacheControl.noStore())
                .body(Map.of("code", error.code()));
    }

    @ExceptionHandler(org.springframework.dao.PessimisticLockingFailureException.class)
    public ResponseEntity<Map<String, String>> concurrentChange() {
        return failure(new ProjectFailure(409, "PROJECT_CONCURRENT_CHANGE"));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<Map<String, String>> conflict() {
        return failure(new ProjectFailure(409, "PROJECT_CONFLICT"));
    }

    @ExceptionHandler({
        HttpMessageNotReadableException.class,
        MethodArgumentTypeMismatchException.class
    })
    public ResponseEntity<Map<String, String>> invalid() {
        return failure(new ProjectFailure(400, "PROJECT_VALIDATION_FAILED"));
    }
}
