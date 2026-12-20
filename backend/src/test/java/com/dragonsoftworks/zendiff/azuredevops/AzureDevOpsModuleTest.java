package com.dragonsoftworks.zendiff.azuredevops;

import static org.assertj.core.api.Assertions.assertThat;

import com.dragonsoftworks.zendiff.shared.provider.PullRequestProvider;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.modulith.test.ApplicationModuleTest;

@ApplicationModuleTest
class AzureDevOpsModuleTest {

    @Autowired private PullRequestProvider provider;

    @Test
    void registersAzureDevOpsProvider() {
        assertThat(provider).isInstanceOf(AzureDevOpsProvider.class);
        assertThat(provider.kind()).isEqualTo("azure-devops");
        assertThat(provider.displayName()).isEqualTo("Azure DevOps");
    }
}
