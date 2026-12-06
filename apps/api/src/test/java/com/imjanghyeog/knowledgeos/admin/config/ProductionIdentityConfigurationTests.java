package com.imjanghyeog.knowledgeos.admin.config;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

@ExtendWith(OutputCaptureExtension.class)
class ProductionIdentityConfigurationTests {

    private final ApplicationContextRunner contextRunner =
            new ApplicationContextRunner()
                    .withUserConfiguration(
                            IdentityConfiguration.class, ProductionIdentityConfiguration.class)
                    .withPropertyValues(
                            "knowledge-os.identity.owner-id=123456",
                            "knowledge-os.identity.application-base-url=https://knowledge.example.test",
                            "knowledge-os.identity.owner-password-hash=$2a$12$a8XEjZMky1WnEzUMGIInSeed0fiiG8nDQRyKSJIukYtJNHmlSZMFS",
                            "server.servlet.session.cookie.secure=true");

    @Test
    void secureProductionConfigurationStarts() {
        contextRunner
                .withPropertyValues("spring.profiles.active=production")
                .run(
                        context -> {
                            assertThat(context).hasNotFailed();
                            assertThat(context)
                                    .hasSingleBean(ProductionIdentityConfiguration.class);
                        });
    }

    @Test
    void productionRejectsExplicitInsecureCookie(CapturedOutput output) {
        contextRunner
                .withPropertyValues(
                        "spring.profiles.active=production",
                        "server.servlet.session.cookie.secure=false")
                .run(
                        context -> {
                            assertThat(context).hasFailed();
                            assertThat(context.getStartupFailure())
                                    .hasRootCauseMessage(
                                            "Production requires server.servlet.session.cookie.secure=true");
                        });
        assertThat(output.getAll()).doesNotContain("synthetic-secret-marker");
    }

    @Test
    void productionRejectsHttpOriginEvenWithSecureCookie() {
        contextRunner
                .withPropertyValues(
                        "spring.profiles.active=production",
                        "knowledge-os.identity.application-base-url=http://knowledge.example.test")
                .run(
                        context -> {
                            assertThat(context).hasFailed();
                            assertThat(context.getStartupFailure())
                                    .hasRootCauseMessage(
                                            "Production requires HTTPS for knowledge-os.identity.application-base-url");
                        });
    }

    @Test
    void productionCannotBeDisabledByAnAdditionalLocalProfile() {
        contextRunner
                .withPropertyValues(
                        "spring.profiles.active=local,production",
                        "server.servlet.session.cookie.secure=false")
                .run(
                        context -> {
                            assertThat(context).hasFailed();
                            assertThat(context.getStartupFailure())
                                    .hasRootCauseMessage(
                                            "Production requires server.servlet.session.cookie.secure=true");
                        });
    }

    @Test
    void explicitLocalHttpConfigurationRemainsAvailable() {
        contextRunner
                .withPropertyValues(
                        "knowledge-os.identity.application-base-url=http://localhost:3000",
                        "server.servlet.session.cookie.secure=false")
                .run(
                        context -> {
                            assertThat(context).hasNotFailed();
                            assertThat(context)
                                    .doesNotHaveBean(ProductionIdentityConfiguration.class);
                        });
    }
}
