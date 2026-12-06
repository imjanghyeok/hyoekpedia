package com.imjanghyeog.knowledgeos.admin.application;

import com.imjanghyeog.knowledgeos.admin.OwnerActor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

class OwnerActorTests {
    @Test
    void allZeroPrincipalIsRejectedEvenWithOwnerAuthority() {
        for (String id : List.of("0", "0".repeat(32))) {
            var authentication =
                    UsernamePasswordAuthenticationToken.authenticated(
                            id,
                            null,
                            List.of(
                                    new SimpleGrantedAuthority(
                                            OwnerIdentityPolicy.OWNER_AUTHORITY)));
            assertThatThrownBy(() -> OwnerActor.id(authentication))
                    .isInstanceOf(AccessDeniedException.class);
        }
    }

    @Test
    void positiveStableIdIsPreservedExactly() {
        var authentication =
                UsernamePasswordAuthenticationToken.authenticated(
                        "123456",
                        null,
                        List.of(new SimpleGrantedAuthority(OwnerIdentityPolicy.OWNER_AUTHORITY)));
        assertThat(OwnerActor.id(authentication)).isEqualTo("123456");
    }
}
