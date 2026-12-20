package com.dragonsoftworks.zendiff.azuredevops.internal;

import static org.assertj.core.api.Assertions.assertThat;

import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;

import org.springframework.core.io.ClassPathResource;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Base64;

final class AzureDevOpsTestSupport {

    static final String CLOUD_URL = "https://dev.azure.com/sample-org";
    static final String PROJECT = "Sample Project";
    static final String SECRET = "super-secret-pat-value";
    static final String BASIC_AUTH =
            "Basic "
                    + Base64.getEncoder()
                            .encodeToString((":" + SECRET).getBytes(StandardCharsets.UTF_8));

    private AzureDevOpsTestSupport() {}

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
