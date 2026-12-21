// Copied from dsw-guidelines presets/spring @ v1.0.0-372-gb3b73d9; do not edit, rerun bin/preset.
package com.dragonsoftworks.zendiff.core.internal;

import lombok.RequiredArgsConstructor;

import org.springframework.context.annotation.Configuration;
import org.springframework.modulith.events.FailedEventPublications;
import org.springframework.modulith.events.ResubmissionOptions;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

/**
 * Resubmits failed Spring Modulith event publications every minute and enables scheduling in core
 * (spring.md section 9, events). Only publications marked failed are resubmitted; queued or
 * processing ones are untouched.
 */
@Configuration(proxyBeanMethods = false)
@EnableScheduling
@RequiredArgsConstructor
class DswEventResubmission {

    private final FailedEventPublications publications;

    @Scheduled(fixedDelayString = "PT1M", initialDelayString = "PT1M")
    void resubmitFailed() {
        publications.resubmit(ResubmissionOptions.defaults());
    }
}
