package com.dragonsoftworks.zendiff.azuredevops.internal;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.client.support.RestClientHttpServiceGroupConfigurer;
import org.springframework.web.service.registry.ImportHttpServices;

import tools.jackson.databind.json.JsonMapper;

import java.time.Clock;

@Configuration
@ImportHttpServices(group = AzureDevOpsTransport.GROUP, types = AzureDevOpsApi.class)
class AzureDevOpsConfig {

    @Bean
    RestClientHttpServiceGroupConfigurer azureDevOpsGroupConfigurer(JsonMapper json) {
        return groups ->
                groups.filterByName(AzureDevOpsTransport.GROUP)
                        .forEachClient(
                                (group, builder) -> AzureDevOpsTransport.configure(builder, json));
    }

    @Bean
    AzureDevOpsClient azureDevOpsClient(
            AzureDevOpsApi api,
            JsonMapper json,
            Clock clock,
            AzureDevOpsPullRequestMapper pullRequestMapper,
            AzureDevOpsThreadMapper threadMapper,
            AzureDevOpsRevisionMapper revisionMapper,
            AzureDevOpsUserMapper userMapper) {
        AzureDevOpsHttp http = new AzureDevOpsHttp(api, clock);
        return new AzureDevOpsClient(
                new AzureDevOpsConnectionProbe(http, json, userMapper),
                new AzureDevOpsProjectReader(http, json),
                new AzureDevOpsPullRequestReader(
                        http, json, new AzureDevOpsThreadReader(http, json), pullRequestMapper),
                new AzureDevOpsWriter(http, json, threadMapper),
                new AzureDevOpsRevisionReader(http, json, revisionMapper),
                new AzureDevOpsReviewThreadReader(http, json, threadMapper),
                new AzureDevOpsContentReader(http));
    }
}
