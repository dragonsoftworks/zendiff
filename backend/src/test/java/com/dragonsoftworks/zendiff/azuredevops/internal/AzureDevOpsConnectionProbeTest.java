package com.dragonsoftworks.zendiff.azuredevops.internal;

import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.BASIC_AUTH;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.CLOUD_URL;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.PROJECT;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.SECRET;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.assertRejectedWithoutSecret;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.fixture;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import tools.jackson.databind.json.JsonMapper;

import java.time.Clock;

/** Happy paths and primary probe failures for {@link AzureDevOpsConnectionProbe}. */
class AzureDevOpsConnectionProbeTest {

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
    void cloudConnectionSucceedsWithBasicAuthAndVersion71() {
        expectConnectionDataOk(CLOUD_URL);
        expectProjectOk(CLOUD_URL, "Sample%20Project");
        expectCodeProbeOk(CLOUD_URL, "Sample%20Project");

        ConnectionCheck result = probe.check(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET);

        assertThat(result.outcome()).isEqualTo(Outcome.OK);
        assertThat(result.detail()).isEmpty();
        server.verify();
    }

    @Test
    void cloudUrlWithTrailingSlashesIsNormalized() {
        expectConnectionDataOk(CLOUD_URL);
        expectProjectOk(CLOUD_URL, "Sample%20Project");
        expectCodeProbeOk(CLOUD_URL, "Sample%20Project");

        ConnectionCheck result =
                probe.check(new ConnectionTarget(CLOUD_URL + "///", PROJECT), SECRET);

        assertThat(result.outcome()).isEqualTo(Outcome.OK);
        server.verify();
    }

    @Test
    void onPremCollectionUrlWithTrailingSlashSucceeds() {
        String base = "https://tfs.example.com/tfs/DefaultCollection";
        expectConnectionDataOk(base);
        expectProjectOk(base, "Platform");
        expectCodeProbeOk(base, "Platform");

        ConnectionCheck result = probe.check(new ConnectionTarget(base + "/", "Platform"), SECRET);

        assertThat(result.outcome()).isEqualTo(Outcome.OK);
        server.verify();
    }

    @Test
    void anonymousConnectionDataIsUnauthorized() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(
                        withSuccess(
                                fixture("connection-data-anonymous.json"),
                                MediaType.APPLICATION_JSON));

        ConnectionCheck result = probe.check(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET);

        assertRejectedWithoutSecret(result, Outcome.UNAUTHORIZED);
        server.verify();
    }

    @Test
    void http401OnCodeProbeIsUnauthorized() {
        expectConnectionDataOk(CLOUD_URL);
        expectProjectOk(CLOUD_URL, "Sample%20Project");
        server.expect(
                        requestTo(
                                CLOUD_URL
                                        + "/Sample%20Project/_apis/git/repositories?$top=1&api-version="
                                        + AzureDevOpsClient.API_VERSION))
                .andRespond(
                        withStatus(HttpStatus.UNAUTHORIZED)
                                .contentType(MediaType.APPLICATION_JSON)
                                .body(fixture("unauthorized.json")));

        ConnectionCheck result = probe.check(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET);

        assertRejectedWithoutSecret(result, Outcome.UNAUTHORIZED);
        server.verify();
    }

    @Test
    void http403OnCodeProbeIsMissingScope() {
        expectConnectionDataOk(CLOUD_URL);
        expectProjectOk(CLOUD_URL, "Sample%20Project");
        server.expect(
                        requestTo(
                                CLOUD_URL
                                        + "/Sample%20Project/_apis/git/repositories?$top=1&api-version="
                                        + AzureDevOpsClient.API_VERSION))
                .andRespond(
                        withStatus(HttpStatus.FORBIDDEN)
                                .contentType(MediaType.APPLICATION_JSON)
                                .body(fixture("code-probe-forbidden.json")));

        ConnectionCheck result = probe.check(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET);

        assertRejectedWithoutSecret(result, Outcome.MISSING_SCOPE);
        server.verify();
    }

    @Test
    void http404OnProjectIsProjectNotFound() {
        expectConnectionDataOk(CLOUD_URL);
        server.expect(
                        requestTo(
                                CLOUD_URL
                                        + "/_apis/projects/missing-project?api-version="
                                        + AzureDevOpsClient.API_VERSION))
                .andRespond(
                        withStatus(HttpStatus.NOT_FOUND)
                                .contentType(MediaType.APPLICATION_JSON)
                                .body(fixture("project-not-found.json")));

        ConnectionCheck result =
                probe.check(new ConnectionTarget(CLOUD_URL, "missing-project"), SECRET);

        assertRejectedWithoutSecret(result, Outcome.PROJECT_NOT_FOUND);
        server.verify();
    }

    private void expectConnectionDataOk(String base) {
        expectOk(base + "/_apis/connectionData", "connection-data-ok.json");
    }

    private void expectProjectOk(String base, String encodedProject) {
        expectOk(
                base
                        + "/_apis/projects/"
                        + encodedProject
                        + "?api-version="
                        + AzureDevOpsClient.API_VERSION,
                "project-ok.json");
    }

    private void expectCodeProbeOk(String base, String encodedProject) {
        expectOk(
                base
                        + "/"
                        + encodedProject
                        + "/_apis/git/repositories?$top=1&api-version="
                        + AzureDevOpsClient.API_VERSION,
                "repositories-ok.json");
    }

    private void expectOk(String url, String fixtureName) {
        server.expect(requestTo(url))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header(HttpHeaders.AUTHORIZATION, BASIC_AUTH))
                .andExpect(header(HttpHeaders.ACCEPT, MediaType.APPLICATION_JSON_VALUE))
                .andRespond(withSuccess(fixture(fixtureName), MediaType.APPLICATION_JSON));
    }
}
