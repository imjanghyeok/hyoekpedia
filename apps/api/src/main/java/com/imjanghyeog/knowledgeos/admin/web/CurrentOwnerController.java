package com.imjanghyeog.knowledgeos.admin.web;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import com.imjanghyeog.knowledgeos.admin.OwnerActor;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/workspace/owner")
public class CurrentOwnerController {

    @GetMapping
    ResponseEntity<CurrentOwnerResponse> currentOwner(
            Authentication principal, CsrfToken csrfToken) {
        String providerId = OwnerActor.id(principal);
        CurrentOwnerResponse body =
                new CurrentOwnerResponse(
                        "local",
                        providerId,
                        "owner",
                        csrfToken.getHeaderName(),
                        csrfToken.getToken());
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
    }

    public record CurrentOwnerResponse(
            String provider,
            String providerId,
            String login,
            String csrfHeaderName,
            String csrfToken) {}
}
