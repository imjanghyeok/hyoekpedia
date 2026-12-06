package com.imjanghyeog.knowledgeos.admin.config;

import com.imjanghyeog.knowledgeos.shared.web.SimulationRequestLimits;
import org.springframework.security.web.access.intercept.AuthorizationFilter;
import java.io.IOException;

import com.imjanghyeog.knowledgeos.admin.application.OwnerIdentityPolicy;
import com.imjanghyeog.knowledgeos.admin.application.LocalOwnerAuthenticationProvider;
import com.imjanghyeog.knowledgeos.admin.web.OwnerLoginRateLimitFilter;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import com.imjanghyeog.knowledgeos.shared.web.CorrelationIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AuthenticationTrustResolver;
import org.springframework.security.authentication.AuthenticationTrustResolverImpl;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;
import org.springframework.security.web.csrf.InvalidCsrfTokenException;
import org.springframework.security.web.csrf.MissingCsrfTokenException;

@Configuration(proxyBeanMethods = false)
public class SecurityConfiguration {
    private static final Logger log = LoggerFactory.getLogger(SecurityConfiguration.class);
    private static final String SESSION_COOKIE_NAME = "KNOWLEDGE_OS_SESSION";
    private static final AuthenticationTrustResolver AUTHENTICATION_TRUST_RESOLVER =
            new AuthenticationTrustResolverImpl();

    @Bean
    SecurityFilterChain securityFilterChain(
            HttpSecurity http, LocalOwnerAuthenticationProvider provider) throws Exception {
        HttpSessionCsrfTokenRepository csrfTokenRepository = new HttpSessionCsrfTokenRepository();

        http.authorizeHttpRequests(
                        authorize ->
                                authorize
                                        .requestMatchers(
                                                HttpMethod.GET,
                                                "/api/public/**",
                                                "/actuator/health/**",
                                                "/livez",
                                                "/readyz",
                                                "/v3/api-docs",
                                                "/api/owner/login")
                                        .permitAll()
                                        .requestMatchers(SimulationRequestLimits.PUBLIC_RUN)
                                        .permitAll()
                                        .requestMatchers("/api/owner/session", "/error")
                                        .permitAll()
                                        .requestMatchers("/api/workspace/**")
                                        .hasAuthority(OwnerIdentityPolicy.OWNER_AUTHORITY)
                                        .anyRequest()
                                        .denyAll())
                .csrf(
                        csrf ->
                                csrf.csrfTokenRepository(csrfTokenRepository)
                                        .ignoringRequestMatchers(
                                                SimulationRequestLimits.PUBLIC_RUN))
                .requestCache(cache -> cache.disable())
                .sessionManagement(
                        session ->
                                session.sessionCreationPolicy(SessionCreationPolicy.IF_REQUIRED)
                                        .sessionFixation(fixation -> fixation.migrateSession()))
                .exceptionHandling(
                        exceptions ->
                                exceptions
                                        .authenticationEntryPoint(
                                                (request, response, exception) ->
                                                        writeError(
                                                                request,
                                                                response,
                                                                HttpStatus.UNAUTHORIZED,
                                                                "AUTHENTICATION_REQUIRED"))
                                        .accessDeniedHandler(
                                                (request, response, exception) -> {
                                                    Authentication authentication =
                                                            SecurityContextHolder.getContext()
                                                                    .getAuthentication();
                                                    if (authentication == null
                                                            || !authentication.isAuthenticated()
                                                            || AUTHENTICATION_TRUST_RESOLVER
                                                                    .isAnonymous(authentication)) {
                                                        writeError(
                                                                request,
                                                                response,
                                                                HttpStatus.UNAUTHORIZED,
                                                                "AUTHENTICATION_REQUIRED");
                                                        return;
                                                    }
                                                    String code =
                                                            exception
                                                                                    instanceof
                                                                                    InvalidCsrfTokenException
                                                                            || exception
                                                                                    instanceof
                                                                                    MissingCsrfTokenException
                                                                    ? "CSRF_TOKEN_INVALID"
                                                                    : "OWNER_ACCESS_REQUIRED";
                                                    writeError(
                                                            request,
                                                            response,
                                                            HttpStatus.FORBIDDEN,
                                                            code);
                                                }))
                .authenticationProvider(provider)
                .addFilterBefore(new SimulationRequestLimits(), AuthorizationFilter.class)
                .addFilterBefore(
                        new OwnerLoginRateLimitFilter(), UsernamePasswordAuthenticationFilter.class)
                .formLogin(
                        login ->
                                login.loginProcessingUrl("/api/owner/session")
                                        .successHandler(
                                                (request, response, authentication) -> {
                                                    log.info(
                                                            "identity.session outcome=login-success provider=local");
                                                    response.setStatus(
                                                            HttpStatus.NO_CONTENT.value());
                                                    response.setHeader(
                                                            HttpHeaders.CACHE_CONTROL, "no-store");
                                                })
                                        .failureHandler(
                                                (request, response, exception) -> {
                                                    log.warn(
                                                            "identity.session outcome=login-failure provider=local");
                                                    writeError(
                                                            request,
                                                            response,
                                                            HttpStatus.UNAUTHORIZED,
                                                            "OWNER_LOGIN_FAILED");
                                                }))
                .logout(
                        logout ->
                                logout.logoutUrl("/api/workspace/session/logout")
                                        .addLogoutHandler(
                                                (request, response, authentication) -> {
                                                    if (authentication != null) {
                                                        log.info(
                                                                "identity.session outcome=logout provider=local providerId={}",
                                                                authentication.getName());
                                                    }
                                                })
                                        .deleteCookies(SESSION_COOKIE_NAME)
                                        .logoutSuccessHandler(
                                                (request, response, authentication) -> {
                                                    response.setStatus(
                                                            HttpStatus.NO_CONTENT.value());
                                                    response.setHeader(
                                                            HttpHeaders.CACHE_CONTROL, "no-store");
                                                }));

        return http.build();
    }

    private static void writeError(
            HttpServletRequest request,
            HttpServletResponse response,
            HttpStatus status,
            String code)
            throws IOException {
        Object correlationId = request.getAttribute(CorrelationIdFilter.REQUEST_ATTRIBUTE);
        response.setStatus(status.value());
        response.setCharacterEncoding("UTF-8");
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
        response.getWriter()
                .write("{\"code\":\"" + code + "\",\"correlationId\":\"" + correlationId + "\"}");
    }
}
