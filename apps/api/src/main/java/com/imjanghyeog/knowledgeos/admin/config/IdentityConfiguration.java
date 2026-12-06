package com.imjanghyeog.knowledgeos.admin.config;

import com.imjanghyeog.knowledgeos.admin.application.LocalOwnerAuthenticationProvider;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(IdentityProperties.class)
public class IdentityConfiguration {

    @Bean
    LocalOwnerAuthenticationProvider localOwnerAuthenticationProvider(
            IdentityProperties properties) {
        return new LocalOwnerAuthenticationProvider(properties, new BCryptPasswordEncoder(12));
    }
}
