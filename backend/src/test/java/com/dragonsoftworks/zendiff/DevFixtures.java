package com.dragonsoftworks.zendiff;

import com.dragonsoftworks.zendiff.azuredevops.AzureDevOpsService;
import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsFixtureClient;
import com.dragonsoftworks.zendiff.connections.ConnectionCreateRequest;
import com.dragonsoftworks.zendiff.connections.ConnectionService;
import com.dragonsoftworks.zendiff.core.SecretStore;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;

import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Dev fake data: the real Azure DevOps service reads the JSON fixtures instead of the network, the
 * keychain is in memory, and one connection is created at startup. No secrets, no network.
 */
@TestConfiguration(proxyBeanMethods = false)
class DevFixtures {

    @Bean
    static BeanPostProcessor fixtureAzureDevOps() {
        AzureDevOpsFixtureClient fixtures = new AzureDevOpsFixtureClient();
        return new BeanPostProcessor() {
            @Override
            public Object postProcessAfterInitialization(Object bean, String beanName) {
                return bean instanceof AzureDevOpsService
                        ? new AzureDevOpsService(fixtures.client)
                        : bean;
            }
        };
    }

    @Bean
    @Primary
    SecretStore memorySecretStore() {
        return new SecretStore() {
            private final Map<String, String> data = new ConcurrentHashMap<>();

            @Override
            public Optional<String> get(String key) {
                return Optional.ofNullable(data.get(key));
            }

            @Override
            public void put(String key, String secret) {
                data.put(key, secret);
            }

            @Override
            public void delete(String key) {
                data.remove(key);
            }
        };
    }

    @Bean
    ApplicationRunner demoConnection(ConnectionService connections) {
        return args -> {
            if (connections.list().isEmpty()) {
                connections.create(
                        new ConnectionCreateRequest(
                                ProviderKind.AZURE_DEVOPS,
                                "https://dev.azure.com/sample-org",
                                "Sample Project",
                                "demo-token",
                                null));
            }
        };
    }
}
