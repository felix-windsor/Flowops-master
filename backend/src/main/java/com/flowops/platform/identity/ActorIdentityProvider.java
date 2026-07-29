package com.flowops.platform.identity;

import com.flowops.domain.Models.User;
import java.util.Optional;

/** Port implemented by local sessions today and an enterprise OIDC adapter later. */
public interface ActorIdentityProvider {
    Optional<User> authenticate(String authorization);
}
