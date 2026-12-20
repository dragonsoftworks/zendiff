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
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import tools.jackson.databind.json.JsonMapper;

import java.time.Clock;

class AzureDevOpsConnectionProbeTest {

    private MockRestServiceServer server;
    private AzureDevOpsConnectionProbe probe;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        AzureDevOpsTransport.configure(builder);
        server = MockRestServiceServer.bindTo(builder).build();
        probe =
                new AzureDevOpsConnectionProbe(
                        new AzureDevOpsHttp(AzureDevOpsTestSupport.api(builder), Clock.systemUTC()),
                        JsonMapper.builder().build());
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

    @Test
    void html404OnProjectIsProjectNotFoundNotUnauthorized() {
        expectConnectionDataOk(CLOUD_URL);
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

    @Test
    void oversizedResponseBodyIsBoundedAndRejectedSafely() {
        String huge = "{" + "\"x\":\"" + "a".repeat(300 * 1024) + "\"}";
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(withSuccess(huge, MediaType.APPLICATION_JSON));

        ConnectionCheck result = probe.check(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET);

        assertRejectedWithoutSecret(result, Outcome.UNREACHABLE);
        server.verify();
    }

    @ParameterizedTest
    @CsvSource({"403, MISSING_SCOPE", "500, UNREACHABLE", "401, UNAUTHORIZED"})
    void projectErrorsOtherThan404MapByStatus(int status, Outcome expected) {
        expectConnectionDataOk(CLOUD_URL);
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
        expectConnectionDataOk(CLOUD_URL);
        expectProjectOk(CLOUD_URL, "Sample%20Project");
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

    private void expectConnectionDataOk(String base) {
        server.expect(requestTo(base + "/_apis/connectionData"))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header(HttpHeaders.AUTHORIZATION, BASIC_AUTH))
                .andExpect(header(HttpHeaders.ACCEPT, MediaType.APPLICATION_JSON_VALUE))
                .andRespond(
                        withSuccess(
                                fixture("connection-data-ok.json"), MediaType.APPLICATION_JSON));
    }

    private void expectProjectOk(String base, String encodedProject) {
        server.expect(
                        requestTo(
                                base
                                        + "/_apis/projects/"
                                        + encodedProject
                                        + "?api-version="
                                        + AzureDevOpsClient.API_VERSION))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header(HttpHeaders.AUTHORIZATION, BASIC_AUTH))
                .andExpect(header(HttpHeaders.ACCEPT, MediaType.APPLICATION_JSON_VALUE))
                .andRespond(withSuccess(fixture("project-ok.json"), MediaType.APPLICATION_JSON));
    }

    private void expectCodeProbeOk(String base, String encodedProject) {
        server.expect(
                        requestTo(
                                base
                                        + "/"
                                        + encodedProject
                                        + "/_apis/git/repositories?$top=1&api-version="
                                        + AzureDevOpsClient.API_VERSION))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header(HttpHeaders.AUTHORIZATION, BASIC_AUTH))
                .andExpect(header(HttpHeaders.ACCEPT, MediaType.APPLICATION_JSON_VALUE))
                .andRespond(
                        withSuccess(fixture("repositories-ok.json"), MediaType.APPLICATION_JSON));
    }
}
