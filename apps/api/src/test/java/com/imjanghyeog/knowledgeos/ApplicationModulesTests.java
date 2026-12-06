package com.imjanghyeog.knowledgeos;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.modulith.core.ApplicationModule;
import org.springframework.modulith.core.ApplicationModules;

class ApplicationModulesTests {

    @Test
    void applicationModulesUseOnlyTheirDeclaredBoundaries() {
        var modules = ApplicationModules.of(ApiApplication.class);
        assertThat(modules.stream().map(ApplicationModule::getIdentifier).map(Object::toString))
                .containsExactlyInAnyOrder(
                        "admin", "article", "config", "discovery", "project", "shared", "visual");
        modules.verify();
    }
}
