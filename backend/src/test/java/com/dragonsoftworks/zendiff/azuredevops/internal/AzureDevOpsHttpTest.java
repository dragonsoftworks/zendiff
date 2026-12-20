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
import static org.springframework.test.web.client.response.MockRestResponseCreators.withException;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsHttp.ProbeResult;
import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsHttp.ValidatedTarget;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
import com.sun.net.httpserver.HttpServer;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.DefaultUriBuilderFactory;

import java.io.IOException;
import java.net.ConnectException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.SocketTimeoutException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.concurrent.atomic.AtomicInteger;

import javax.net.ssl.SSLHandshakeException;

class AzureDevOpsHttpTest {

    private MockRestServiceServer server;
    private AzureDevOpsHttp http;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        AzureDevOpsTransport.configure(builder);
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

    @Test
    void http429WithRetryAfterDateAndMissingHeader() {
        Clock fixed = Clock.fixed(Instant.parse("2026-12-20T00:00:00Z"), ZoneOffset.UTC);
        RestClient.Builder builder = RestClient.builder();
        AzureDevOpsTransport.configure(builder);
        MockRestServiceServer localServer = MockRestServiceServer.bindTo(builder).build();
        AzureDevOpsHttp localHttp = new AzureDevOpsHttp(AzureDevOpsTestSupport.api(builder), fixed);
        ValidatedTarget target =
                AzureDevOpsHttp.validate(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET).target();

        localServer
                .expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(
                        withStatus(HttpStatus.TOO_MANY_REQUESTS)
                                .header(HttpHeaders.RETRY_AFTER, "Sun, 20 Dec 2026 00:01:30 GMT"));
        ProbeResult dateResult =
                localHttp.execute(
                        target,
                        "connectionData",
                        false,
                        api ->
                                api.connectionData(
                                        new DefaultUriBuilderFactory(CLOUD_URL),
                                        target.authHeader(),
                                        AzureDevOpsHttp.MAX_BODY_BYTES));
        assertRejectedWithoutSecret(dateResult.rejection(), Outcome.THROTTLED);
        assertThat(dateResult.rejection().retryAfter()).isEqualTo(Duration.ofSeconds(90));
        localServer.verify();

        localServer.reset();
        localServer
                .expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS));
        ProbeResult missingResult =
                localHttp.execute(
                        target,
                        "connectionData",
                        false,
                        api ->
                                api.connectionData(
                                        new DefaultUriBuilderFactory(CLOUD_URL),
                                        target.authHeader(),
                                        AzureDevOpsHttp.MAX_BODY_BYTES));
        assertRejectedWithoutSecret(missingResult.rejection(), Outcome.THROTTLED);
        assertThat(missingResult.rejection().retryAfter()).isNull();
        localServer.verify();
    }

    @Test
    void server5xxIsUnreachable() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(
                        withStatus(HttpStatus.SERVICE_UNAVAILABLE)
                                .contentType(MediaType.APPLICATION_JSON)
                                .body(fixture("server-error.json")));

        ProbeResult result = getConnectionData(false);

        assertRejectedWithoutSecret(result.rejection(), Outcome.UNREACHABLE);
        server.verify();
    }

    @Test
    void timeoutIsUnreachable() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(withException(new SocketTimeoutException("read timed out")));

        ProbeResult result = getConnectionData(false);

        assertRejectedWithoutSecret(result.rejection(), Outcome.UNREACHABLE);
        server.verify();
    }

    @Test
    void connectionRefusedIsUnreachable() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(withException(new ConnectException("connection refused")));

        ProbeResult result = getConnectionData(false);

        assertRejectedWithoutSecret(result.rejection(), Outcome.UNREACHABLE);
        server.verify();
    }

    @Test
    void tlsFailureIsUnreachable() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(withException(new SSLHandshakeException("untrusted cert")));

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
    void bodyAtSmallCapIsAcceptedAndOneByteOverIsUnreachable() {
        String atCap = "{\"a\":\"" + "x".repeat(AzureDevOpsHttp.MAX_BODY_BYTES - 8) + "\"}";
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(withSuccess(atCap, MediaType.APPLICATION_JSON));
        ProbeResult ok = getConnectionData(false);
        assertThat(ok.rejection()).isNull();
        assertThat(ok.body()).hasSize(AzureDevOpsHttp.MAX_BODY_BYTES);
        server.verify();

        server.reset();
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(withSuccess(atCap + " ", MediaType.APPLICATION_JSON));
        ProbeResult over = getConnectionData(false);
        assertRejectedWithoutSecret(over.rejection(), Outcome.UNREACHABLE);
        assertThat(over.body()).isNull();
        server.verify();
    }

    @Test
    void bodyOver256KbIsRejectedNotTruncated() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(
                        withSuccess(
                                "x".repeat(AzureDevOpsHttp.MAX_BODY_BYTES * 2),
                                MediaType.APPLICATION_JSON));

        ProbeResult result = getConnectionData(false);

        assertRejectedWithoutSecret(result.rejection(), Outcome.UNREACHABLE);
        server.verify();
    }

    @Test
    void pullRequestPageOver4MibIsRejectedAndAtCapAccepted() {
        ValidatedTarget target =
                AzureDevOpsHttp.validate(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET).target();
        String atCap = "x".repeat(AzureDevOpsHttp.MAX_LIST_BODY_BYTES);
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(withSuccess(atCap, MediaType.APPLICATION_JSON));
        ProbeResult ok =
                http.execute(
                        target,
                        "pull requests",
                        true,
                        api ->
                                api.connectionData(
                                        new DefaultUriBuilderFactory(CLOUD_URL),
                                        target.authHeader(),
                                        AzureDevOpsHttp.MAX_LIST_BODY_BYTES));
        assertThat(ok.rejection()).isNull();
        assertThat(ok.body()).hasSize(AzureDevOpsHttp.MAX_LIST_BODY_BYTES);

        server.reset();
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(withSuccess(atCap + "x", MediaType.APPLICATION_JSON));
        ProbeResult over =
                http.execute(
                        target,
                        "pull requests",
                        true,
                        api ->
                                api.connectionData(
                                        new DefaultUriBuilderFactory(CLOUD_URL),
                                        target.authHeader(),
                                        AzureDevOpsHttp.MAX_LIST_BODY_BYTES));
        assertRejectedWithoutSecret(over.rejection(), Outcome.UNREACHABLE);
        server.verify();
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

    @Test
    void redirectIsNotFollowed() throws IOException {
        AtomicInteger signInHits = new AtomicInteger();
        HttpServer local =
                HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        local.createContext(
                "/_apis/connectionData",
                exchange -> {
                    exchange.getResponseHeaders().add("Location", "/signin");
                    exchange.sendResponseHeaders(302, -1);
                    exchange.close();
                });
        local.createContext(
                "/signin",
                exchange -> {
                    signInHits.incrementAndGet();
                    exchange.sendResponseHeaders(200, -1);
                    exchange.close();
                });
        local.start();
        try {
            RestClient.Builder builder = RestClient.builder();
            AzureDevOpsTransport.configure(builder);
            AzureDevOpsHttp real =
                    new AzureDevOpsHttp(AzureDevOpsTestSupport.api(builder), Clock.systemUTC());
            ValidatedTarget target =
                    AzureDevOpsHttp.validate(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET)
                            .target();
            String localBase = "http://127.0.0.1:" + local.getAddress().getPort();

            ProbeResult result =
                    real.execute(
                            target,
                            "connectionData",
                            false,
                            api ->
                                    api.connectionData(
                                            new DefaultUriBuilderFactory(localBase),
                                            target.authHeader(),
                                            AzureDevOpsHttp.MAX_BODY_BYTES));

            assertRejectedWithoutSecret(result.rejection(), Outcome.UNAUTHORIZED);
            assertThat(signInHits).hasValue(0);
        } finally {
            local.stop(0);
        }
    }

    private ProbeResult getConnectionData(boolean projectMissingIs404) {
        ValidatedTarget target =
                AzureDevOpsHttp.validate(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET).target();
        return http.execute(
                target,
                "connectionData",
                projectMissingIs404,
                api ->
                        api.connectionData(
                                new DefaultUriBuilderFactory(CLOUD_URL),
                                target.authHeader(),
                                AzureDevOpsHttp.MAX_BODY_BYTES));
    }
}
