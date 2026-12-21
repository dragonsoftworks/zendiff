package com.dragonsoftworks.zendiff.azuredevops.internal;

import static org.assertj.core.api.Assertions.assertThat;

import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;

import org.springframework.core.io.ClassPathResource;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;

import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Base64;

final class AzureDevOpsTestSupport {

    static final JsonMapper JSON = JsonMapper.builder().build();
    static final String CLOUD_URL = "https://dev.azure.com/sample-org";
    static final String PROJECT = "Sample Project";
    static final String SECRET = "super-secret-pat-value";
    static final String BASIC_AUTH =
            "Basic "
                    + Base64.getEncoder()
                            .encodeToString((":" + SECRET).getBytes(StandardCharsets.UTF_8));

    private AzureDevOpsTestSupport() {}

    static String pullRequestsUrl(int top, int skip) {
        return CLOUD_URL
                + "/Sample%20Project/_apis/git/pullrequests?searchCriteria.status=active&$top="
                + top
                + "&$skip="
                + skip
                + "&api-version="
                + AzureDevOpsClient.API_VERSION;
    }

    static String threadsUrl(String repositoryId, long pullRequestId) {
        return CLOUD_URL
                + "/Sample%20Project/_apis/git/repositories/"
                + repositoryId
                + "/pullRequests/"
                + pullRequestId
                + "/threads?api-version="
                + AzureDevOpsClient.API_VERSION;
    }

    static AzureDevOpsApi api(RestClient.Builder builder) {
        return HttpServiceProxyFactory.builderFor(RestClientAdapter.create(builder.build()))
                .build()
                .createClient(AzureDevOpsApi.class);
    }

    static void assertRejectedWithoutSecret(ConnectionCheck check, Outcome expected) {
        assertThat(check.outcome()).isEqualTo(expected);
        assertThat(check.detail()).doesNotContain(SECRET).doesNotContain(BASIC_AUTH);
        assertThat(check.toString()).doesNotContain(SECRET).doesNotContain(BASIC_AUTH);
    }

    static String fixture(String name) {
        try {
            return new ClassPathResource("azuredevops/" + name)
                    .getContentAsString(StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new IllegalStateException("Missing test fixture: " + name, e);
        }
    }
}
