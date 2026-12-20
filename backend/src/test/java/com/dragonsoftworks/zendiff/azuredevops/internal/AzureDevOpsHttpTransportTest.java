package com.dragonsoftworks.zendiff.azuredevops.internal;

import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.CLOUD_URL;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.PROJECT;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.SECRET;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.assertRejectedWithoutSecret;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withException;

import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsHttp.ProbeResult;
import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsHttp.ValidatedTarget;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.sun.net.httpserver.HttpServer;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.DefaultUriBuilderFactory;

import java.io.IOException;
import java.net.ConnectException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.SocketTimeoutException;
import java.time.Clock;
import java.util.concurrent.atomic.AtomicInteger;

import javax.net.ssl.SSLHandshakeException;

/** Redirect-blocking and transport-error mapping in {@link AzureDevOpsHttp}. */
class AzureDevOpsHttpTransportTest {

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
    void illegalArgumentExceptionOnTransportIsUnreachable() {
        ValidatedTarget target =
                AzureDevOpsHttp.validate(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET).target();

        ProbeResult result =
                http.execute(
                        target,
                        "connectionData",
                        Outcome.UNREACHABLE,
                        api -> {
                            throw new IllegalArgumentException("bad uri");
                        });

        assertRejectedWithoutSecret(result.rejection(), Outcome.UNREACHABLE);
    }

    @Test
    void timeoutIsUnreachable() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(withException(new SocketTimeoutException("read timed out")));

        ProbeResult result = getConnectionData();

        assertRejectedWithoutSecret(result.rejection(), Outcome.UNREACHABLE);
        server.verify();
    }

    @Test
    void connectionRefusedIsUnreachable() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(withException(new ConnectException("connection refused")));

        ProbeResult result = getConnectionData();

        assertRejectedWithoutSecret(result.rejection(), Outcome.UNREACHABLE);
        server.verify();
    }

    @Test
    void tlsFailureIsUnreachable() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(withException(new SSLHandshakeException("untrusted cert")));

        ProbeResult result = getConnectionData();

        assertRejectedWithoutSecret(result.rejection(), Outcome.UNREACHABLE);
        server.verify();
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
                            Outcome.UNREACHABLE,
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

    private ProbeResult getConnectionData() {
        ValidatedTarget target =
                AzureDevOpsHttp.validate(new ConnectionTarget(CLOUD_URL, PROJECT), SECRET).target();
        return http.execute(
                target,
                "connectionData",
                Outcome.UNREACHABLE,
                api ->
                        api.connectionData(
                                new DefaultUriBuilderFactory(CLOUD_URL),
                                target.authHeader(),
                                AzureDevOpsHttp.MAX_BODY_BYTES));
    }
}
