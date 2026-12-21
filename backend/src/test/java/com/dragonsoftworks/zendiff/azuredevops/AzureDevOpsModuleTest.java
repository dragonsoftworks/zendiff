package com.dragonsoftworks.zendiff.azuredevops;

import static org.assertj.core.api.Assertions.assertThat;

import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsService;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProvider;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.modulith.test.ApplicationModuleTest;

@ApplicationModuleTest
class AzureDevOpsModuleTest {

    @Autowired private PullRequestProvider provider;

    @Test
    void registersAzureDevOpsService() {
        assertThat(provider).isInstanceOf(AzureDevOpsService.class);
        assertThat(provider.kind()).isEqualTo(ProviderKind.AZURE_DEVOPS);
        assertThat(provider.displayName()).isEqualTo("Azure DevOps");
    }
}
