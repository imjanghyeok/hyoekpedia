package com.imjanghyeog.knowledgeos.config;

import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityScheme;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
public class OpenApiConfiguration {

    @Bean
    OpenAPI knowledgeOsOpenApi() {
        return new OpenAPI()
                .components(
                        new Components()
                                .addSecuritySchemes(
                                        "ownerSession",
                                        new SecurityScheme()
                                                .type(SecurityScheme.Type.APIKEY)
                                                .in(SecurityScheme.In.COOKIE)
                                                .name("KNOWLEDGE_OS_SESSION")
                                                .description(
                                                        "Owner session; state-changing requests also require X-CSRF-TOKEN"))
                                .addSecuritySchemes(
                                        "desktopToken",
                                        new SecurityScheme()
                                                .type(SecurityScheme.Type.HTTP)
                                                .scheme("bearer")
                                                .description(
                                                        "Owner-paired AI transport only; cannot access owner/document/publication APIs")))
                .info(
                        new Info()
                                .title("Knowledge OS API")
                                .version("0.3.1")
                                .description(
                                        "HTTP contract for the Knowledge OS modular monolith."));
    }
}
