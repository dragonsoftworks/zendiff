package com.dragonsoftworks.zendiff.review;

import static org.assertj.core.api.Assertions.assertThat;

import com.dragonsoftworks.zendiff.settings.SettingsService;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.modulith.test.ApplicationModuleTest;

@ApplicationModuleTest
class ReviewModuleTest {

    @Autowired private ApplicationContext context;

    @Test
    void bootsAloneWithoutOtherModules() {
        assertThat(context.getBeanProvider(SettingsService.class).getIfAvailable()).isNull();
    }
}
