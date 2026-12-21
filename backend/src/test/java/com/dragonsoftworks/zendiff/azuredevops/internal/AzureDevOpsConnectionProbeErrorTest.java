package com.dragonsoftworks.zendiff.azuredevops.internal;

import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.CLOUD_URL;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.PROJECT;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.SECRET;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.assertRejectedWithoutSecret;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.fixture;

import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import tools.jackson.databind.json.JsonMapper;

import java.time.Clock;

/** Secondary probe error mapping for {@link AzureDevOpsConnectionProbe}. */
class AzureDevOpsConnectionProbeErrorTest {

    private MockRestServiceServer server;
    private AzureDevOpsConnectionProbe probe;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        AzureDevOpsTransport.configure(builder, AzureDevOpsTestSupport.JSON);
        server = MockRestServiceServer.bindTo(builder).build();
        probe =
                new AzureDevOpsConnectionProbe(
                        new AzureDevOpsHttp(AzureDevOpsTestSupport.api(builder), Clock.systemUTC()),
                        JsonMapper.builder().build(),
                        new AzureDevOpsUserMapperImpl());
    }

    @Test
    void html404OnProjectIsProjectNotFoundNotUnauthorized() {
        expectConnectionDataOk();
        server.expect(
                        requestTo(
                                CLOUD_URL
                                        + "/_apis/projects/missing-project?api-version="
                                        + AzureDevOpsClient.API_VERSION))
                .andRespond(
                        withStatus(HttpStatus.NOT_FOUND)
                                .contentType(MediaType.TEXT_HTML)
                                .body(fixture("login-page.html")));

        ConnectionCheck result =
                probe.check(new ConnectionTarget(CLOUD_URL, "missing-project"), SECRET);

        assertRejectedWithoutSecret(result, Outcome.PROJECT_NOT_FOUND);
        server.verify();
    }

    @Test
    void malformedJsonOnConnectionDataIsUnreachable() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(withSuccess("{not-json", MediaType.APPLICATION_JSON));

        ConnectionCheck result = probe.check(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET);

        assertRejectedWithoutSecret(result, Outcome.UNREACHABLE);
        server.verify();
    }

    @ParameterizedTest
    @CsvSource({
        "401, UNAUTHORIZED",
        "403, MISSING_SCOPE",
        "429, THROTTLED",
        "500, UNREACHABLE",
        "503, UNREACHABLE"
    })
    void projectErrorsOtherThan404MapByStatus(int status, Outcome expected) {
        expectConnectionDataOk();
        server.expect(
                        requestTo(
                                CLOUD_URL
                                        + "/_apis/projects/Sample%20Project?api-version="
                                        + AzureDevOpsClient.API_VERSION))
                .andRespond(withStatus(HttpStatus.valueOf(status)));

        ConnectionCheck result = probe.check(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET);

        assertRejectedWithoutSecret(result, expected);
        server.verify();
    }

    @Test
    void http404OnCodeProbeIsProjectNotFound() {
        expectConnectionDataOk();
        server.expect(
                        requestTo(
                                CLOUD_URL
                                        + "/_apis/projects/Sample%20Project?api-version="
                                        + AzureDevOpsClient.API_VERSION))
                .andRespond(withSuccess(fixture("project-ok.json"), MediaType.APPLICATION_JSON));
        server.expect(
                        requestTo(
                                CLOUD_URL
                                        + "/Sample%20Project/_apis/git/repositories?$top=1&api-version="
                                        + AzureDevOpsClient.API_VERSION))
                .andRespond(withStatus(HttpStatus.NOT_FOUND));

        ConnectionCheck result = probe.check(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET);

        assertRejectedWithoutSecret(result, Outcome.PROJECT_NOT_FOUND);
        server.verify();
    }

    private void expectConnectionDataOk() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(
                        withSuccess(
                                fixture("connection-data-ok.json"), MediaType.APPLICATION_JSON));
    }
}
