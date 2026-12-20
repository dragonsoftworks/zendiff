package com.dragonsoftworks.zendiff.review;

import static org.assertj.core.api.Assertions.assertThat;

import com.dragonsoftworks.zendiff.connections.ActiveConnections;
import com.dragonsoftworks.zendiff.settings.SettingsService;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.modulith.test.ApplicationModuleTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

@ApplicationModuleTest
class ReviewModuleTest {

    @MockitoBean private ActiveConnections connections;
    @Autowired private ApplicationContext context;

    @Test
    void bootsAloneWithoutOtherModules() {
        assertThat(context.getBeanProvider(SettingsService.class).getIfAvailable()).isNull();
    }
}
