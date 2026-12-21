package com.dragonsoftworks.zendiff.azuredevops.internal;

import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsPullRequestReaderTest.REPO_A;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.BASIC_AUTH;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.CLOUD_URL;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.PROJECT;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.SECRET;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.assertRejectedWithoutSecret;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.fixture;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.pullRequestsUrl;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.threadsUrl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsHttp.ProbeResult;
import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsHttp.ValidatedTarget;
import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsPullRequestReader.Limits;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.DefaultUriBuilderFactory;

import tools.jackson.databind.json.JsonMapper;

import java.time.Clock;

/** Response size cap enforcement across probes, pull request lists and thread lists. */
class AzureDevOpsSizeCapTest {

    private static final ConnectionTarget TARGET = new ConnectionTarget(CLOUD_URL, PROJECT);
    private static final Limits SMALL = new Limits(2, 10, Long.MAX_VALUE, 4, 100, Long.MAX_VALUE);

    private MockRestServiceServer server;
    private AzureDevOpsHttp http;
    private AzureDevOpsConnectionProbe probe;
    private AzureDevOpsPullRequestReader reader;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        AzureDevOpsTransport.configure(builder, AzureDevOpsTestSupport.JSON);
        server = MockRestServiceServer.bindTo(builder).ignoreExpectOrder(true).build();
        http = new AzureDevOpsHttp(AzureDevOpsTestSupport.api(builder), Clock.systemUTC());
        JsonMapper json = JsonMapper.builder().build();
        probe = new AzureDevOpsConnectionProbe(http, json, new AzureDevOpsUserMapperImpl());
        reader =
                new AzureDevOpsPullRequestReader(
                        http,
                        json,
                        new AzureDevOpsThreadReader(http, json),
                        new AzureDevOpsPullRequestMapperImpl());
    }

    @Test
    void probeAt256KbCapIsAcceptedAndOneByteOverIsUnreachable() {
        String atCap = "{\"a\":\"" + "x".repeat(AzureDevOpsHttp.MAX_BODY_BYTES - 8) + "\"}";
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(withSuccess(atCap, MediaType.APPLICATION_JSON));
        ProbeResult ok = getConnectionData(AzureDevOpsHttp.MAX_BODY_BYTES);
        assertThat(ok.rejection()).isNull();
        assertThat(ok.body()).hasSize(AzureDevOpsHttp.MAX_BODY_BYTES);
        server.verify();

        server.reset();
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(withSuccess(atCap + " ", MediaType.APPLICATION_JSON));
        ProbeResult over = getConnectionData(AzureDevOpsHttp.MAX_BODY_BYTES);
        assertRejectedWithoutSecret(over.rejection(), Outcome.UNREACHABLE);
        assertThat(over.body()).isNull();
        server.verify();
    }

    @Test
    void probeCheckRejectsBodyOver256KbAsUnreachable() {
        String huge = "{\"x\":\"" + "a".repeat(AzureDevOpsHttp.MAX_BODY_BYTES) + "\"}";
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(withSuccess(huge, MediaType.APPLICATION_JSON));

        ConnectionCheck result = probe.check(TARGET, SECRET);

        assertRejectedWithoutSecret(result, Outcome.UNREACHABLE);
        server.verify();
    }

    @Test
    void contentLengthHeaderOverCapIsRejectedAsUnreachable() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(
                        withSuccess("{}", MediaType.APPLICATION_JSON)
                                .header(
                                        HttpHeaders.CONTENT_LENGTH,
                                        String.valueOf(AzureDevOpsHttp.MAX_BODY_BYTES + 1)));

        ProbeResult result = getConnectionData(AzureDevOpsHttp.MAX_BODY_BYTES);

        assertRejectedWithoutSecret(result.rejection(), Outcome.UNREACHABLE);
        server.verify();
    }

    @Test
    void listPageAt4MibCapIsAcceptedAndOneByteOverIsUnreachable() {
        String atCap = "x".repeat(AzureDevOpsHttp.MAX_LIST_BODY_BYTES);
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(withSuccess(atCap, MediaType.APPLICATION_JSON));
        ProbeResult ok = getConnectionData(AzureDevOpsHttp.MAX_LIST_BODY_BYTES);
        assertThat(ok.rejection()).isNull();
        assertThat(ok.body()).hasSize(AzureDevOpsHttp.MAX_LIST_BODY_BYTES);

        server.reset();
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(withSuccess(atCap + "x", MediaType.APPLICATION_JSON));
        ProbeResult over = getConnectionData(AzureDevOpsHttp.MAX_LIST_BODY_BYTES);
        assertRejectedWithoutSecret(over.rejection(), Outcome.UNREACHABLE);
        server.verify();
    }

    @Test
    void pullRequestListOver4MibIsUnreachable() {
        String prefix = "{\"value\":[{\"pullRequestId\":1,\"title\":\"";
        String suffix = "\"}]}";
        int padding = AzureDevOpsHttp.MAX_LIST_BODY_BYTES - prefix.length() - suffix.length() + 1;
        String huge = prefix + "a".repeat(padding) + suffix;
        server.expect(requestTo(pullRequestsUrl(2, 0)))
                .andRespond(withSuccess(huge, MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> reader.openPullRequests(TARGET, SECRET, SMALL))
                .isInstanceOfSatisfying(
                        ProviderFailure.class,
                        e -> {
                            assertThat(e.getOutcome()).isEqualTo(Outcome.UNREACHABLE);
                            assertThat(e.getMessage())
                                    .doesNotContain(SECRET)
                                    .doesNotContain(BASIC_AUTH);
                        });
        server.verify();
    }

    @Test
    void threadListOver4MibIsUnreachable() {
        server.expect(requestTo(pullRequestsUrl(2, 0)))
                .andRespond(
                        withSuccess(
                                fixture("pull-requests-page-2.json"), MediaType.APPLICATION_JSON));
        String huge =
                "{\"value\":[{\"comments\":[{\"content\":\""
                        + "a".repeat(AzureDevOpsHttp.MAX_LIST_BODY_BYTES)
                        + "\"}]}]}";
        server.expect(requestTo(threadsUrl(REPO_A, 39)))
                .andRespond(withSuccess(huge, MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> reader.openPullRequests(TARGET, SECRET, SMALL))
                .isInstanceOfSatisfying(
                        ProviderFailure.class,
                        e -> {
                            assertThat(e.getOutcome()).isEqualTo(Outcome.UNREACHABLE);
                            assertThat(e.getMessage())
                                    .doesNotContain(SECRET)
                                    .doesNotContain(BASIC_AUTH);
                        });
        server.verify();
    }

    private ProbeResult getConnectionData(int limit) {
        ValidatedTarget target = AzureDevOpsHttp.validate(TARGET, SECRET).target();
        return http.execute(
                target,
                "connectionData",
                Outcome.UNREACHABLE,
                api ->
                        api.connectionData(
                                new DefaultUriBuilderFactory(CLOUD_URL),
                                target.authHeader(),
                                limit));
    }
}
