package com.dragonsoftworks.zendiff.core.internal;

import org.jspecify.annotations.Nullable;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * {@code app.*}; {@code launchToken} binds {@code APP_LAUNCH_TOKEN}, set only by the dev loop, the
 * AOT training run and tests (desktop.md section 2 step 3).
 */
@Validated
@ConfigurationProperties("app")
public record AppProperties(@Nullable String launchToken) {

    /** Hides the launch token: the default record toString() would log it (spring.md rule 18). */
    @Override
    public String toString() {
        return "AppProperties[launchToken=" + (launchToken == null ? "unset" : "***") + "]";
    }
}
