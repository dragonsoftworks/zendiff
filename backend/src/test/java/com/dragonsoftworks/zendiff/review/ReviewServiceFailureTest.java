package com.dragonsoftworks.zendiff.review;

import static com.dragonsoftworks.zendiff.review.ReviewServiceTest.ACTIVE;
import static com.dragonsoftworks.zendiff.review.ReviewServiceTest.TARGET;
import static com.dragonsoftworks.zendiff.review.ReviewServiceTest.user;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.dragonsoftworks.zendiff.connections.ActiveConnectionService;
import com.dragonsoftworks.zendiff.core.AppException;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
import com.dragonsoftworks.zendiff.shared.provider.ProviderGuide;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProvider;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.springframework.http.HttpStatus;

import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/** Provider failures on either parallel call, and cancellation of the other call. */
class ReviewServiceFailureTest {

    private final PullRequestProvider provider = mock(PullRequestProvider.class);
    private final ActiveConnectionService connections = mock(ActiveConnectionService.class);
    private final ReviewService service =
            ReviewTestSupport.reviewService(List.of(provider), connections);

    private record Case(
            Outcome outcome,
            Duration retryAfter,
            Class<? extends AppException> type,
            HttpStatus status,
            String code) {}

    private static final List<Case> CASES =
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
                            Outcome.NOT_FOUND,
                            null,
                            ReviewNotFound.class,
                            HttpStatus.NOT_FOUND,
                            "review.item-not-found"),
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

    @BeforeEach
    void setUp() {
        when(provider.kind()).thenReturn(ProviderKind.AZURE_DEVOPS);
        when(connections.active()).thenReturn(Optional.of(ACTIVE));
        when(provider.guide())
                .thenReturn(
                        new ProviderGuide(
                                List.of(),
                                ProviderGuide.SERVER_URL + "/_usersSettings/tokens",
                                List.of("Code (Read & Write)")));
    }

    @Test
    void mapsCurrentUserFailuresToReviewCodes() {
        when(provider.openPullRequests(TARGET, "pat-123")).thenReturn(List.of());
        for (Case c : CASES) {
            doThrow(new ProviderFailure(c.outcome(), "boom", c.retryAfter()))
                    .when(provider)
                    .currentUser(TARGET, "pat-123");
            assertMapped(c);
        }
    }

    @Test
    void mapsPullRequestFailuresToReviewCodes() {
        when(provider.currentUser(TARGET, "pat-123")).thenReturn(user("me"));
        for (Case c : CASES) {
            doThrow(new ProviderFailure(c.outcome(), "boom", c.retryAfter()))
                    .when(provider)
                    .openPullRequests(TARGET, "pat-123");
            assertMapped(c);
        }
    }

    @Test
    void forbiddenOmitsTokenPageUrlWhenNullOrBlank() {
        var nullUrl =
                new ReviewForbidden(
                        "review.forbidden", "Missing scope", List.of("Code (Read)"), null);
        var blankUrl =
                new ReviewForbidden(
                        "review.forbidden", "Missing scope", List.of("Code (Read)"), " ");

        assertThat(nullUrl.getProperties())
                .containsEntry("requiredScopes", List.of("Code (Read)"))
                .doesNotContainKey("tokenPageUrl");
        assertThat(blankUrl.getProperties())
                .containsEntry("requiredScopes", List.of("Code (Read)"))
                .doesNotContainKey("tokenPageUrl");
    }

    @Test
    void missingScopeNamesScopesAndTheTokenPageOfTheServer() {
        when(provider.currentUser(TARGET, "pat-123")).thenReturn(user("me"));
        doThrow(new ProviderFailure(Outcome.MISSING_SCOPE, "403"))
                .when(provider)
                .openPullRequests(TARGET, "pat-123");

        assertThatThrownBy(service::openPullRequests)
                .isInstanceOfSatisfying(
                        ReviewForbidden.class,
                        e ->
                                assertThat(e.getProperties())
                                        .containsEntry(
                                                "requiredScopes", List.of("Code (Read & Write)"))
                                        .containsEntry(
                                                "tokenPageUrl",
                                                "https://dev.azure.com/acme/_usersSettings/tokens"));
    }

    @Test
    void throttledWithoutRetryAfterUsesFallbackDuration() {
        when(provider.openPullRequests(TARGET, "pat-123")).thenReturn(List.of());
        doThrow(new ProviderFailure(Outcome.THROTTLED, "slow down", (Duration) null))
                .when(provider)
                .currentUser(TARGET, "pat-123");

        assertThatThrownBy(service::openPullRequests)
                .isInstanceOfSatisfying(
                        ReviewThrottled.class,
                        e -> assertThat(e.getRetryAfter()).isEqualTo(Duration.ofSeconds(60)));
    }

    @Test
    @Timeout(10)
    void aFailedCallCancelsTheOtherWithoutWaitingForIt() throws InterruptedException {
        CountDownLatch interrupted = new CountDownLatch(1);
        when(provider.currentUser(TARGET, "pat-123"))
                .thenAnswer(invocation -> {
                    try {
                        new CountDownLatch(1).await();
                    } catch (InterruptedException e) {
                        interrupted.countDown();
                        throw e;
                    }
                    return user("me");
                });
        doThrow(new ProviderFailure(Outcome.UNREACHABLE, "down"))
                .when(provider)
                .openPullRequests(TARGET, "pat-123");

        assertThatThrownBy(service::openPullRequests).isInstanceOf(ReviewUnavailable.class);
        assertThat(interrupted.await(5, TimeUnit.SECONDS)).isTrue();
    }

    private void assertMapped(Case c) {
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
