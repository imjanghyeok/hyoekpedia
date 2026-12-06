package com.imjanghyeog.knowledgeos.admin.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Lazy;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;

@Configuration(proxyBeanMethods = false)
@Profile("production")
@Lazy(false)
public class ProductionIdentityConfiguration {

    public ProductionIdentityConfiguration(IdentityProperties properties, Environment environment) {
        if (!"https".equals(properties.applicationBaseUrl().getScheme())) {
            throw new IllegalStateException(
                    "Production requires HTTPS for knowledge-os.identity.application-base-url");
        }
        if (!Boolean.TRUE.equals(
                environment.getProperty("server.servlet.session.cookie.secure", Boolean.class))) {
            throw new IllegalStateException(
                    "Production requires server.servlet.session.cookie.secure=true");
        }
    }
}
