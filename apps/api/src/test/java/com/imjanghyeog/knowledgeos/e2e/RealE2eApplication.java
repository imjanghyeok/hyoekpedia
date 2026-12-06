package com.imjanghyeog.knowledgeos.e2e;

import com.imjanghyeog.knowledgeos.ApiApplication;
import org.springframework.boot.SpringApplication;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;

/** Test classpath only: synthetic local credentials, real application/security/database. */
public final class RealE2eApplication {
    private RealE2eApplication() {}

    static void requireTestEnvironment(Environment environment) {
        if (!environment.acceptsProfiles(Profiles.of("real-e2e"))
                || environment.acceptsProfiles(Profiles.of("production"))) {
            throw new IllegalStateException(
                    "Synthetic local owner requires real-e2e without production");
        }
    }

    public static void main(String[] args) {
        SpringApplication application = new SpringApplication(ApiApplication.class);
        application.addInitializers(
                context -> {
                    requireTestEnvironment(context.getEnvironment());
                    context.getEnvironment()
                            .getPropertySources()
                            .addFirst(
                                    new org.springframework.core.env.MapPropertySource(
                                            "synthetic-local-owner",
                                            java.util.Map.of(
                                                    "knowledge-os.codex.worker-enabled",
                                                    true,
                                                    "knowledge-os.identity.owner-id",
                                                    "123456",
                                                    "knowledge-os.identity.owner-password-hash",
                                                    com.imjanghyeog.knowledgeos
                                                            .LocalOwnerTestCredentials.HASH)));
                });
        application.run(args);
    }
}
