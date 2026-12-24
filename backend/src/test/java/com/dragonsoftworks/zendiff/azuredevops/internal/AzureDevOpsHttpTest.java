package com.dragonsoftworks.zendiff.azuredevops.internal;

import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.BASIC_AUTH;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.CLOUD_URL;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.PROJECT;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.SECRET;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.assertRejectedWithoutSecret;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.fixture;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsHttp.ProbeResult;
import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsHttp.ValidatedTarget;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.client.response.DefaultResponseCreator;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.DefaultUriBuilderFactory;

import java.time.Clock;
import java.time.Duration;

/** HTTP status classification and target validation in {@link AzureDevOpsHttp}. */
class AzureDevOpsHttpTest {

    private MockRestServiceServer server;
    private AzureDevOpsHttp http;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        AzureDevOpsTransport.configure(builder, AzureDevOpsTestSupport.JSON);
        server = MockRestServiceServer.bindTo(builder).build();
        http = new AzureDevOpsHttp(AzureDevOpsTestSupport.api(builder), Clock.systemUTC());
    }

    @Test
    void http401OnConnectionDataIsUnauthorized() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andExpect(header(HttpHeaders.AUTHORIZATION, BASIC_AUTH))
                .andRespond(
                        withStatus(HttpStatus.UNAUTHORIZED)
                                .contentType(MediaType.APPLICATION_JSON)
                                .body(fixture("unauthorized.json")));

        ProbeResult result = getConnectionData(false);

        assertRejectedWithoutSecret(result.rejection(), Outcome.UNAUTHORIZED);
        server.verify();
    }

    @Test
    void http203SignInPageIsUnauthorized() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(
                        withStatus(HttpStatus.NON_AUTHORITATIVE_INFORMATION)
                                .contentType(MediaType.TEXT_HTML)
                                .body(fixture("login-page.html")));

        ProbeResult result = getConnectionData(false);

        assertRejectedWithoutSecret(result.rejection(), Outcome.UNAUTHORIZED);
        server.verify();
    }

    @Test
    void http200HtmlLoginPageIsUnauthorized() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(withSuccess(fixture("login-page.html"), MediaType.TEXT_HTML));

        ProbeResult result = getConnectionData(false);

        assertRejectedWithoutSecret(result.rejection(), Outcome.UNAUTHORIZED);
        server.verify();
    }

    @Test
    void http200TextPlainHtmlLoginPageIsUnauthorized() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(withSuccess(fixture("login-page.html"), MediaType.TEXT_PLAIN));

        ProbeResult result = getConnectionData(false);

        assertRejectedWithoutSecret(result.rejection(), Outcome.UNAUTHORIZED);
        server.verify();
    }

    @Test
    void redirectToSignInPageIsUnauthorized() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(
                        withStatus(HttpStatus.FOUND)
                                .header(HttpHeaders.LOCATION, "https://spsprod.example/_signin"));

        ProbeResult result = getConnectionData(false);

        assertRejectedWithoutSecret(result.rejection(), Outcome.UNAUTHORIZED);
        server.verify();
    }

    @Test
    void http404OnConnectionDataIsUnreachable() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(
                        withStatus(HttpStatus.NOT_FOUND)
                                .contentType(MediaType.APPLICATION_JSON)
                                .body(fixture("project-not-found.json")));

        ProbeResult result = getConnectionData(false);

        assertRejectedWithoutSecret(result.rejection(), Outcome.UNREACHABLE);
        server.verify();
    }

    @Test
    void http429WithRetryAfterSecondsIsThrottledWithoutRetry() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(
                        withStatus(HttpStatus.TOO_MANY_REQUESTS)
                                .header(HttpHeaders.RETRY_AFTER, "120"));

        ProbeResult result = getConnectionData(false);

        assertRejectedWithoutSecret(result.rejection(), Outcome.THROTTLED);
        assertThat(result.rejection().retryAfter()).isEqualTo(Duration.ofSeconds(120));
        server.verify();
    }

    @ParameterizedTest
    @ValueSource(ints = {500, 502, 503, 504})
    void server5xxIsUnreachable(int status) {
        DefaultResponseCreator response = withStatus(HttpStatus.valueOf(status));
        if (status == HttpStatus.SERVICE_UNAVAILABLE.value()) {
            response.contentType(MediaType.APPLICATION_JSON).body(fixture("server-error.json"));
        }
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData")).andRespond(response);

        ProbeResult result = getConnectionData(false);

        assertRejectedWithoutSecret(result.rejection(), Outcome.UNREACHABLE);
        server.verify();
    }

    @Test
    void invalidInputsNeverThrow() {
        assertRejectedWithoutSecret(
                AzureDevOpsHttp.validate(new ConnectionTarget("not a url", PROJECT), SECRET)
                        .rejection(),
                Outcome.UNREACHABLE);
        assertRejectedWithoutSecret(
                AzureDevOpsHttp.validate(
                                new ConnectionTarget("ftp://example.com/org", PROJECT), SECRET)
                        .rejection(),
                Outcome.UNREACHABLE);
        assertRejectedWithoutSecret(
                AzureDevOpsHttp.validate(new ConnectionTarget(CLOUD_URL, " "), SECRET).rejection(),
                Outcome.PROJECT_NOT_FOUND);
        assertRejectedWithoutSecret(
                AzureDevOpsHttp.validate(new ConnectionTarget(CLOUD_URL, PROJECT), "").rejection(),
                Outcome.UNAUTHORIZED);
    }

    @Test
    void plainHttpServerUrlIsRejected() {
        assertRejectedWithoutSecret(
                AzureDevOpsHttp.validate(
                                new ConnectionTarget("http://tfs.example.com/tfs", PROJECT), SECRET)
                        .rejection(),
                Outcome.UNREACHABLE);
        assertThatThrownBy(() ->
                        AzureDevOpsHttp.requireValid(
                                new ConnectionTarget("http://tfs.example.com", PROJECT), SECRET))
                .isInstanceOf(ProviderFailure.class);
    }

    private ProbeResult getConnectionData(boolean projectMissingIs404) {
        ValidatedTarget target =
                AzureDevOpsHttp.validate(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET).target();
        return http.execute(
                target,
                "connectionData",
                projectMissingIs404 ? Outcome.PROJECT_NOT_FOUND : Outcome.UNREACHABLE,
                api ->
                        api.connectionData(
                                new DefaultUriBuilderFactory(CLOUD_URL),
                                target.authHeader(),
                                AzureDevOpsHttp.MAX_BODY_BYTES));
    }
}
