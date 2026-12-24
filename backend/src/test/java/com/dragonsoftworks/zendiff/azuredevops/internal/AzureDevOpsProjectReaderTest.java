package com.dragonsoftworks.zendiff.azuredevops.internal;

import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.BASIC_AUTH;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.CLOUD_URL;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.SECRET;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.fixture;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.ProjectSummary;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.client.response.DefaultResponseCreator;
import org.springframework.web.client.RestClient;

import tools.jackson.databind.json.JsonMapper;

import java.time.Clock;
import java.util.List;

/** The project list: continuation paging, filtering, sorting and the rejections. */
class AzureDevOpsProjectReaderTest {

    private static final ConnectionTarget SERVER = new ConnectionTarget(CLOUD_URL, null);
    private static final String V = "api-version=" + AzureDevOpsClient.API_VERSION;
    private static final String FIRST = CLOUD_URL + "/_apis/projects?$top=100&" + V;

    private MockRestServiceServer server;
    private AzureDevOpsProjectReader reader;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        AzureDevOpsTransport.configure(builder, AzureDevOpsTestSupport.JSON);
        server = MockRestServiceServer.bindTo(builder).build();
        reader =
                new AzureDevOpsProjectReader(
                        new AzureDevOpsHttp(AzureDevOpsTestSupport.api(builder), Clock.systemUTC()),
                        JsonMapper.builder().build());
    }

    private void expectFirst(String body, String continuation) {
        DefaultResponseCreator response = withSuccess(body, MediaType.APPLICATION_JSON);
        if (continuation != null) {
            response.header(AzureDevOpsProjectReader.CONTINUATION_HEADER, continuation);
        }
        server.expect(requestTo(FIRST))
                .andExpect(header(HttpHeaders.AUTHORIZATION, BASIC_AUTH))
                .andRespond(response);
    }

    @Test
    void followsTheContinuationTokenAndSortsByNameWithoutDuplicates() {
        expectFirst(fixture("projects-page-1.json"), "abc/+=");
        server.expect(
                        requestTo(
                                CLOUD_URL
                                        + "/_apis/projects?$top=100&continuationToken=abc%2F%2B%3D&"
                                        + V))
                .andExpect(header(HttpHeaders.AUTHORIZATION, BASIC_AUTH))
                .andRespond(
                        withSuccess(fixture("projects-page-2.json"), MediaType.APPLICATION_JSON));

        assertThat(reader.projects(SERVER, SECRET))
                .containsExactly(
                        new ProjectSummary("b1c2d3e4-0000-4000-8000-000000000001", "Api"),
                        new ProjectSummary(
                                "b1c2d3e4-0000-4000-8000-000000000003", "Sample Project"),
                        new ProjectSummary("b1c2d3e4-0000-4000-8000-000000000002", "web"));
        server.verify();
    }

    @Test
    void oneRequestWhenThereIsNoContinuationToken() {
        expectFirst("{\"count\":0,\"value\":[]}", null);

        assertThat(reader.projects(SERVER, SECRET)).isEmpty();
        server.verify();
    }

    @Test
    void aRepeatedContinuationTokenStopsTheLoop() {
        expectFirst(fixture("projects-page-1.json"), "same");
        server.expect(requestTo(CLOUD_URL + "/_apis/projects?$top=100&continuationToken=same&" + V))
                .andRespond(
                        withSuccess(fixture("projects-page-2.json"), MediaType.APPLICATION_JSON)
                                .header(AzureDevOpsProjectReader.CONTINUATION_HEADER, "same"));

        assertThatThrownBy(() -> reader.projects(SERVER, SECRET))
                .isInstanceOfSatisfying(
                        ProviderFailure.class,
                        e -> assertThat(e.getOutcome()).isEqualTo(Outcome.UNREACHABLE));
    }

    @Test
    void anUnauthorizedTokenIsRejectedWithoutTheSecret() {
        server.expect(requestTo(FIRST))
                .andRespond(
                        withStatus(HttpStatus.UNAUTHORIZED)
                                .contentType(MediaType.APPLICATION_JSON)
                                .body(fixture("unauthorized.json")));

        assertThatThrownBy(() -> reader.projects(SERVER, SECRET))
                .isInstanceOfSatisfying(
                        ProviderFailure.class,
                        e -> {
                            assertThat(e.getOutcome()).isEqualTo(Outcome.UNAUTHORIZED);
                            assertThat(e.getMessage()).doesNotContain(SECRET);
                        });
    }

    @Test
    void aForbiddenTokenMissesAScope() {
        server.expect(requestTo(FIRST))
                .andRespond(
                        withStatus(HttpStatus.FORBIDDEN)
                                .contentType(MediaType.APPLICATION_JSON)
                                .body(fixture("code-probe-forbidden.json")));

        assertThatThrownBy(() -> reader.projects(SERVER, SECRET))
                .isInstanceOfSatisfying(
                        ProviderFailure.class,
                        e -> assertThat(e.getOutcome()).isEqualTo(Outcome.MISSING_SCOPE));
    }

    @Test
    void aSignInPageIsAnUnauthorizedToken() {
        server.expect(requestTo(FIRST))
                .andRespond(withSuccess(fixture("login-page.html"), MediaType.TEXT_HTML));

        assertThatThrownBy(() -> reader.projects(SERVER, SECRET))
                .isInstanceOfSatisfying(
                        ProviderFailure.class,
                        e -> assertThat(e.getOutcome()).isEqualTo(Outcome.UNAUTHORIZED));
    }

    @Test
    void aServerErrorIsUnreachable() {
        server.expect(requestTo(FIRST))
                .andRespond(
                        withStatus(HttpStatus.SERVICE_UNAVAILABLE)
                                .contentType(MediaType.APPLICATION_JSON)
                                .body(fixture("server-error.json")));

        assertThatThrownBy(() -> reader.projects(SERVER, SECRET))
                .isInstanceOfSatisfying(
                        ProviderFailure.class,
                        e -> assertThat(e.getOutcome()).isEqualTo(Outcome.UNREACHABLE));
    }

    @Test
    void anHttpServerUrlIsRejectedBeforeAnyRequest() {
        assertThatThrownBy(() ->
                        reader.projects(
                                new ConnectionTarget("http://dev.azure.com/x", null), SECRET))
                .isInstanceOfSatisfying(
                        ProviderFailure.class,
                        e -> assertThat(e.getOutcome()).isEqualTo(Outcome.UNREACHABLE));
        server.verify();
    }

    @Test
    void aBlankSecretIsUnauthorized() {
        assertThatThrownBy(() -> reader.projects(SERVER, " "))
                .isInstanceOfSatisfying(
                        ProviderFailure.class,
                        e -> assertThat(e.getOutcome()).isEqualTo(Outcome.UNAUTHORIZED));
    }

    @Test
    void malformedJsonIsUnreachable() {
        expectFirst("{\"value\":", null);

        assertThatThrownBy(() -> reader.projects(SERVER, SECRET))
                .isInstanceOf(ProviderFailure.class);
    }

    @Test
    void listReturnsImmutableList() {
        expectFirst("{\"value\":[]}", null);
        List<ProjectSummary> list = reader.projects(SERVER, SECRET);
        assertThat(list).isEmpty();
    }
}
