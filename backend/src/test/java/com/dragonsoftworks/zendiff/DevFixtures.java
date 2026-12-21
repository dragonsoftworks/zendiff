package com.dragonsoftworks.zendiff;

import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsDemoClient;
import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsService;
import com.dragonsoftworks.zendiff.azuredevops.internal.DemoWorld;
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
 * Dev fake data: the real Azure DevOps service reads the {@code testdata/demo} data set instead of
 * the network, the keychain is in memory, and one connection per demo project is created at
 * startup. No secrets, no network.
 */
@TestConfiguration(proxyBeanMethods = false)
class DevFixtures {

    private static final DemoWorld WORLD = new DemoWorld();

    @Bean
    static BeanPostProcessor fixtureAzureDevOps() {
        AzureDevOpsDemoClient fixtures = new AzureDevOpsDemoClient(WORLD);
        return new FixtureAzureDevOps(fixtures);
    }

    @Bean
    @Primary
    SecretStore memorySecretStore() {
        return new MemorySecretStore();
    }

    @Bean
    ApplicationRunner demoConnection(ConnectionService connections) {
        return args -> {
            if (connections.list().isEmpty()) {
                WORLD.projects()
                        .forEach(project ->
                                connections.create(
                                        new ConnectionCreateRequest(
                                                ProviderKind.AZURE_DEVOPS,
                                                project.organization(),
                                                project.name(),
                                                "demo-token",
                                                null)));
            }
        };
    }

    /** Swaps the real Azure DevOps service for one reading the demo data set. */
    private record FixtureAzureDevOps(AzureDevOpsDemoClient fixtures) implements BeanPostProcessor {
        @Override
        public Object postProcessAfterInitialization(Object bean, String beanName) {
            return bean instanceof AzureDevOpsService
                    ? new AzureDevOpsService(fixtures.client)
                    : bean;
        }
    }

    /** Keychain stand-in that keeps secrets in memory only. */
    private static final class MemorySecretStore implements SecretStore {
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
    }
}
