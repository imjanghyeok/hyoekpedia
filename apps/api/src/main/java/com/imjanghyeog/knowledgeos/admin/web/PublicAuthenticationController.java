package com.imjanghyeog.knowledgeos.admin.web;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/public/authentication")
public class PublicAuthenticationController {

    @GetMapping
    PublicAuthenticationResponse authentication() {
        return new PublicAuthenticationResponse("local", "/login");
    }

    public record PublicAuthenticationResponse(String provider, String loginPath) {}
}
