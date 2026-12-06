package com.imjanghyeog.knowledgeos.admin.config;

import java.util.List;

import io.swagger.v3.oas.models.Operation;
import io.swagger.v3.oas.models.PathItem;
import io.swagger.v3.oas.models.media.Content;
import io.swagger.v3.oas.models.media.ObjectSchema;
import io.swagger.v3.oas.models.media.StringSchema;
import io.swagger.v3.oas.models.parameters.Parameter;
import io.swagger.v3.oas.models.parameters.RequestBody;
import io.swagger.v3.oas.models.responses.ApiResponse;
import io.swagger.v3.oas.models.responses.ApiResponses;
import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Login is implemented by Spring Security, so its operation is described explicitly. */
@Configuration(proxyBeanMethods = false)
public class OwnerLoginOpenApiConfiguration {
    @Bean
    OpenApiCustomizer ownerLoginContract() {
        return api ->
                api.path(
                        "/api/owner/session",
                        new PathItem()
                                .post(
                                        new Operation()
                                                .operationId("createOwnerSession")
                                                .summary("로컬 소유자 비밀번호로 세션 생성")
                                                .description(
                                                        "먼저 GET /api/owner/login으로 받은 CSRF 토큰과 동일 세션 쿠키를 전달합니다. "
                                                                + "성공 후 세션 ID와 CSRF가 교체되므로 /api/workspace/owner에서 새 토큰을 읽습니다.")
                                                .addParametersItem(
                                                        new Parameter()
                                                                .in("header")
                                                                .name("X-CSRF-TOKEN")
                                                                .required(true)
                                                                .schema(new StringSchema()))
                                                .requestBody(
                                                        new RequestBody()
                                                                .required(true)
                                                                .content(
                                                                        new Content()
                                                                                .addMediaType(
                                                                                        "application/x-www-form-urlencoded",
                                                                                        new io
                                                                                                        .swagger
                                                                                                        .v3
                                                                                                        .oas
                                                                                                        .models
                                                                                                        .media
                                                                                                        .MediaType()
                                                                                                .schema(
                                                                                                        new ObjectSchema()
                                                                                                                .addProperty(
                                                                                                                        "username",
                                                                                                                        new StringSchema()
                                                                                                                                ._enum(
                                                                                                                                        List
                                                                                                                                                .of(
                                                                                                                                                        "owner")))
                                                                                                                .addProperty(
                                                                                                                        "password",
                                                                                                                        new StringSchema()
                                                                                                                                .format(
                                                                                                                                        "password")
                                                                                                                                .minLength(
                                                                                                                                        16)
                                                                                                                                .maxLength(
                                                                                                                                        72))
                                                                                                                .required(
                                                                                                                        List
                                                                                                                                .of(
                                                                                                                                        "username",
                                                                                                                                        "password"))))))
                                                .responses(
                                                        new ApiResponses()
                                                                .addApiResponse(
                                                                        "204",
                                                                        new ApiResponse()
                                                                                .description(
                                                                                        "세션 생성, Cache-Control: no-store"))
                                                                .addApiResponse(
                                                                        "401",
                                                                        error(
                                                                                "OWNER_LOGIN_FAILED 또는 익명 요청의 AUTHENTICATION_REQUIRED"))
                                                                .addApiResponse(
                                                                        "403",
                                                                        error(
                                                                                "인증된 세션의 CSRF_TOKEN_INVALID"))
                                                                .addApiResponse(
                                                                        "429",
                                                                        error(
                                                                                "OWNER_LOGIN_RATE_LIMITED; Retry-After: 300")))));
    }

    private static ApiResponse error(String description) {
        return new ApiResponse()
                .description(description)
                .content(
                        new Content()
                                .addMediaType(
                                        "application/json",
                                        new io.swagger.v3.oas.models.media.MediaType()
                                                .schema(
                                                        new ObjectSchema()
                                                                .addProperty(
                                                                        "code", new StringSchema())
                                                                .addProperty(
                                                                        "correlationId",
                                                                        new StringSchema()))));
    }
}
