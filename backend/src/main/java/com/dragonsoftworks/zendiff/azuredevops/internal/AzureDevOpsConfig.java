package com.dragonsoftworks.zendiff.azuredevops.internal;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import tools.jackson.databind.json.JsonMapper;

import java.time.Clock;

@Configuration
class AzureDevOpsConfig {

    @Bean
    AzureDevOpsClient azureDevOpsClient(JsonMapper json, Clock clock) {
        AzureDevOpsHttp http = new AzureDevOpsHttp(AzureDevOpsHttp.defaultRestClient(), clock);
        return new AzureDevOpsClient(
                new AzureDevOpsConnectionProbe(http, json),
                new AzureDevOpsPullRequestReader(http, json));
    }
}
