package com.imjanghyeog.knowledgeos.admin.web;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class OwnerLoginController {

    @GetMapping("/api/owner/login")
    ResponseEntity<LoginCsrfResponse> login(CsrfToken token) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(new LoginCsrfResponse(token.getHeaderName(), token.getToken()));
    }

    public record LoginCsrfResponse(String csrfHeaderName, String csrfToken) {}
}
