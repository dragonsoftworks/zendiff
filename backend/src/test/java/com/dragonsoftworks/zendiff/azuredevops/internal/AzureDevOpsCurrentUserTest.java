package com.dragonsoftworks.zendiff.azuredevops.internal;

import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.CLOUD_URL;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.PROJECT;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.SECRET;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.assertRejectedWithoutSecret;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.fixture;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.CurrentUser;
import com.dragonsoftworks.zendiff.shared.provider.Identity;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import tools.jackson.databind.json.JsonMapper;

import java.time.Clock;
import java.time.Duration;
import java.util.List;

/** The authenticated user from connectionData, and the identities it rejects. */
class AzureDevOpsCurrentUserTest {

    private static final ConnectionTarget TARGET = new ConnectionTarget(CLOUD_URL, PROJECT);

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

    private void respond(String body) {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(withSuccess(body, MediaType.APPLICATION_JSON));
    }

    @Test
    void returnsTheAuthenticatedUserWithoutGroups() {
        respond(fixture("connection-data-ok.json"));

        CurrentUser user = probe.currentUser(TARGET, SECRET);

        assertThat(user)
                .isEqualTo(
                        new CurrentUser(
                                new Identity(
                                        "11111111-2222-3333-4444-555555555555",
                                        "Alex Reviewer",
                                        false),
                                List.of()));
        server.verify();
    }

    @Test
    void prefersTheCustomDisplayNameAndFallsBackToTheProviderName() {
        respond(
                """
                {"authenticatedUser":{"id":"u-1","providerDisplayName":"alex@corp",\
                "customDisplayName":"Alex"}}\
                """);
        assertThat(probe.currentUser(TARGET, SECRET).identity().displayName()).isEqualTo("Alex");
        server.reset();
        respond("{\"authenticatedUser\":{\"id\":\"u-1\",\"providerDisplayName\":\"alex@corp\"}}");
        assertThat(probe.currentUser(TARGET, SECRET).identity().displayName())
                .isEqualTo("alex@corp");
    }

    @ParameterizedTest
    @ValueSource(
            strings = {
                "{}",
                "{\"authenticatedUser\":null}",
                "{\"authenticatedUser\":{}}",
                "{\"authenticatedUser\":{\"id\":\"  \"}}",
                "{\"authenticatedUser\":{\"id\":\"u-9\",\"providerDisplayName\":\"anonymous\"}}"
            })
    void missingBlankOrAnonymousUserIsUnauthorized(String body) {
        respond(body);

        assertRejectedWithoutSecret(probe.check(TARGET, SECRET), Outcome.UNAUTHORIZED);
        server.reset();
        respond(body);
        assertThatThrownBy(() -> probe.currentUser(TARGET, SECRET))
                .isInstanceOfSatisfying(
                        ProviderFailure.class,
                        e -> assertThat(e.getOutcome()).isEqualTo(Outcome.UNAUTHORIZED));
    }

    @Test
    void zeroIdIsAnonymous() {
        respond(fixture("connection-data-anonymous.json"));

        assertThatThrownBy(() -> probe.currentUser(TARGET, SECRET))
                .isInstanceOfSatisfying(
                        ProviderFailure.class,
                        e -> assertThat(e.getOutcome()).isEqualTo(Outcome.UNAUTHORIZED));
    }

    @Test
    void transportErrorsBecomeProviderFailures() {
        server.expect(requestTo(CLOUD_URL + "/_apis/connectionData"))
                .andRespond(
                        withStatus(HttpStatus.TOO_MANY_REQUESTS)
                                .header(HttpHeaders.RETRY_AFTER, "12"));
        assertThatThrownBy(() -> probe.currentUser(TARGET, SECRET))
                .isInstanceOfSatisfying(
                        ProviderFailure.class,
                        e -> {
                            assertThat(e.getOutcome()).isEqualTo(Outcome.THROTTLED);
                            assertThat(e.getRetryAfter()).isEqualTo(Duration.ofSeconds(12));
                        });
        server.reset();
        respond("{not json");
        assertThatThrownBy(() -> probe.currentUser(TARGET, SECRET))
                .isInstanceOfSatisfying(
                        ProviderFailure.class,
                        e -> assertThat(e.getOutcome()).isEqualTo(Outcome.UNREACHABLE));
    }

    @Test
    void invalidTargetFailsBeforeAnyCall() {
        assertThatThrownBy(() -> probe.currentUser(new ConnectionTarget(CLOUD_URL, ""), SECRET))
                .isInstanceOfSatisfying(
                        ProviderFailure.class,
                        e -> assertThat(e.getOutcome()).isEqualTo(Outcome.PROJECT_NOT_FOUND));
        server.verify();
    }
}
