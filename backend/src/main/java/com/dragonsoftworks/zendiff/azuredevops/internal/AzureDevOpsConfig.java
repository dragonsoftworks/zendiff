package com.dragonsoftworks.zendiff.azuredevops.internal;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import tools.jackson.databind.json.JsonMapper;

@Configuration
class AzureDevOpsConfig {

    @Bean
    AzureDevOpsClient azureDevOpsClient(JsonMapper json) {
        return new AzureDevOpsClient(AzureDevOpsClient.defaultRestClient(), json);
    }
}
