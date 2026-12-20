package com.dragonsoftworks.zendiff.connections;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

/** Fake provider and in-memory secret store shared by the connection module tests. */
@TestConfiguration
class ConnectionModuleFakes {

    @Bean
    FakeProvider fakeProvider() {
        return new FakeProvider();
    }

    @Bean
    @Primary
    MemorySecretStore memorySecretStore() {
        return new MemorySecretStore();
    }
}
