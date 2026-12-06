package com.imjanghyeog.knowledgeos.e2e;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

class RealE2eIsolationTests {
    @Test
    void rejectsProductionEvenWithTestProfile() {
        MockEnvironment environment = new MockEnvironment();
        environment.setActiveProfiles("real-e2e", "production");
        assertThatThrownBy(() -> RealE2eApplication.requireTestEnvironment(environment))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void rejectsMissingExplicitTestProfile() {
        assertThatThrownBy(() -> RealE2eApplication.requireTestEnvironment(new MockEnvironment()))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void acceptsOnlyExplicitTestEnvironment() {
        MockEnvironment environment = new MockEnvironment();
        environment.setActiveProfiles("real-e2e");
        RealE2eApplication.requireTestEnvironment(environment);
    }
}
