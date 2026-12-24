// Copied from dsw-guidelines presets/spring @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
package com.dragonsoftworks.zendiff.core.internal;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Clock;

/**
 * The preset's one {@code Clock} bean (one-clock-bean). Main code takes time from an injected
 * {@code Clock}; tests replace it with a fixed or settable clock from DswClockSupport.
 */
@Configuration(proxyBeanMethods = false)
class DswClockConfig {

    @Bean
    Clock clock() {
        return Clock.systemUTC();
    }
}
