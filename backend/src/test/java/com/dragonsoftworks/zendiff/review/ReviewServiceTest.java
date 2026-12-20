package com.dragonsoftworks.zendiff.review;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.dragonsoftworks.zendiff.connections.ActiveConnection;
import com.dragonsoftworks.zendiff.connections.ActiveConnectionService;
import com.dragonsoftworks.zendiff.core.AppException;
import com.dragonsoftworks.zendiff.review.internal.PullRequestMapperImpl;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProvider;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

class ReviewServiceTest {

    private static final ConnectionTarget TARGET =
            new ConnectionTarget("https://dev.azure.com/acme", "Web");
    private static final ActiveConnection ACTIVE =
            new ActiveConnection(ProviderKind.AZURE_DEVOPS, TARGET, "pat-123");

    private final PullRequestProvider provider = mock(PullRequestProvider.class);
    private final ActiveConnectionService connections = mock(ActiveConnectionService.class);
    private final ReviewService service =
            new ReviewService(List.of(provider), connections, new PullRequestMapperImpl());

    @Test
    void returnsMappedPullRequestsWithMineFlagIgnoringIdCase() {
        Instant created = Instant.parse("2026-12-10T09:15:30Z");
        when(provider.kind()).thenReturn(ProviderKind.AZURE_DEVOPS);
        when(connections.active()).thenReturn(Optional.of(ACTIVE));
        when(provider.currentUserId(TARGET, "pat-123")).thenReturn("User-ABC");
        when(provider.openPullRequests(TARGET, "pat-123"))
                .thenReturn(
                        List.of(
                                new PullRequestSummary(
                                        1L,
                                        "My PR",
                                        false,
                                        "web",
                                        "Me",
                                        "user-abc",
                                        "feat/a",
                                        "main",
                                        created,
                                        "https://dev.azure.com/acme/Web/_git/web/pullrequest/1"),
                                new PullRequestSummary(
                                        2L,
                                        "Other PR",
                                        true,
                                        "api",
                                        "Other",
                                        "user-xyz",
                                        "fix/b",
                                        "main",
                                        created,
                                        "https://dev.azure.com/acme/Web/_git/api/pullrequest/2")));

        List<PullRequestResponse> result = service.openPullRequests();

        assertThat(result)
                .containsExactly(
                        new PullRequestResponse(
                                1L,
                                "My PR",
                                false,
                                "web",
                                "Me",
                                "feat/a",
                                "main",
                                created,
                                true,
                                "https://dev.azure.com/acme/Web/_git/web/pullrequest/1"),
                        new PullRequestResponse(
                                2L,
                                "Other PR",
                                true,
                                "api",
                                "Other",
                                "fix/b",
                                "main",
                                created,
                                false,
                                "https://dev.azure.com/acme/Web/_git/api/pullrequest/2"));
    }

    @Test
    void throws404ReviewNotFoundWhenNoActiveConnection() {
        when(connections.active()).thenReturn(Optional.empty());

        assertThatThrownBy(service::openPullRequests)
                .isInstanceOfSatisfying(
                        ReviewNotFound.class,
                        e -> {
                            assertThat(e.getStatus()).isEqualTo(HttpStatus.NOT_FOUND);
                            assertThat(e.getCode()).isEqualTo("review.not-found");
                        });
    }

    @Test
    void throws403ReviewUnauthorizedWhenSecretIsMissing() {
        when(connections.active())
                .thenReturn(
                        Optional.of(new ActiveConnection(ProviderKind.AZURE_DEVOPS, TARGET, "")));

        assertThatThrownBy(service::openPullRequests)
                .isInstanceOfSatisfying(
                        ReviewForbidden.class,
                        e -> {
                            assertThat(e.getStatus()).isEqualTo(HttpStatus.FORBIDDEN);
                            assertThat(e.getCode()).isEqualTo("review.unauthorized");
                        });
        verifyNoInteractions(provider);
    }

    @Test
    void mapsProviderFailuresToDesktopStatusAndReviewCodes() {
        record Case(
                Outcome outcome,
                Duration retryAfter,
                Class<? extends AppException> type,
                HttpStatus status,
                String code) {}
        var cases =
                List.of(
                        new Case(
                                Outcome.UNAUTHORIZED,
                                null,
                                ReviewForbidden.class,
                                HttpStatus.FORBIDDEN,
                                "review.unauthorized"),
                        new Case(
                                Outcome.MISSING_SCOPE,
                                null,
                                ReviewForbidden.class,
                                HttpStatus.FORBIDDEN,
                                "review.forbidden"),
                        new Case(
                                Outcome.PROJECT_NOT_FOUND,
                                null,
                                ReviewNotFound.class,
                                HttpStatus.NOT_FOUND,
                                "review.not-found"),
                        new Case(
                                Outcome.THROTTLED,
                                Duration.ofSeconds(30),
                                ReviewThrottled.class,
                                HttpStatus.SERVICE_UNAVAILABLE,
                                "review.throttled"),
                        new Case(
                                Outcome.UNREACHABLE,
                                null,
                                ReviewUnavailable.class,
                                HttpStatus.BAD_GATEWAY,
                                "review.unavailable"));
        when(provider.kind()).thenReturn(ProviderKind.AZURE_DEVOPS);
        when(connections.active()).thenReturn(Optional.of(ACTIVE));

        for (Case c : cases) {
            doThrow(new ProviderFailure(c.outcome(), "boom", c.retryAfter()))
                    .when(provider)
                    .currentUserId(TARGET, "pat-123");
            assertThatThrownBy(service::openPullRequests)
                    .isInstanceOfSatisfying(
                            c.type(),
                            e -> {
                                assertThat(e.getStatus()).isEqualTo(c.status());
                                assertThat(e.getCode()).isEqualTo(c.code());
                                if (e instanceof ReviewThrottled throttled) {
                                    assertThat(throttled.getRetryAfter()).isEqualTo(c.retryAfter());
                                }
                            });
        }
    }

    @Test
    void throttledWithoutRetryAfterUsesFallbackDuration() {
        when(provider.kind()).thenReturn(ProviderKind.AZURE_DEVOPS);
        when(connections.active()).thenReturn(Optional.of(ACTIVE));
        doThrow(new ProviderFailure(Outcome.THROTTLED, "slow down", (Duration) null))
                .when(provider)
                .currentUserId(TARGET, "pat-123");

        assertThatThrownBy(service::openPullRequests)
                .isInstanceOfSatisfying(
                        ReviewThrottled.class,
                        e -> {
                            assertThat(e.getCode()).isEqualTo("review.throttled");
                            assertThat(e.getRetryAfter()).isEqualTo(Duration.ofSeconds(60));
                        });
    }

    @Test
    void throws502ReviewUnavailableWhenProviderIsUnknown() {
        var noProviders = new ReviewService(List.of(), connections, new PullRequestMapperImpl());
        when(connections.active()).thenReturn(Optional.of(ACTIVE));

        assertThatThrownBy(noProviders::openPullRequests)
                .isInstanceOfSatisfying(
                        ReviewUnavailable.class,
                        e -> {
                            assertThat(e.getStatus()).isEqualTo(HttpStatus.BAD_GATEWAY);
                            assertThat(e.getCode()).isEqualTo("review.unavailable");
                        });
    }
}
