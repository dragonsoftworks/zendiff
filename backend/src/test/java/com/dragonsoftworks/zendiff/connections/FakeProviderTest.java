package com.dragonsoftworks.zendiff.connections;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.groups.Tuple.tuple;

import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.CurrentUser;
import com.dragonsoftworks.zendiff.shared.provider.Identity;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestState;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;
import com.dragonsoftworks.zendiff.shared.provider.ReviewDecision;
import com.dragonsoftworks.zendiff.shared.provider.Reviewer;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

/** Verifies {@link FakeProvider} maps the Azure DevOps JSON fixtures and injects failures. */
class FakeProviderTest {

    private static final ConnectionTarget TARGET =
            new ConnectionTarget("https://dev.azure.com/sample-org", "Sample Project");

    private final FakeProvider provider = new FakeProvider();

    @Test
    void servesConnectionDataAndPagedPullRequestsMappedFromFixtures() {
        assertThat(provider.check(TARGET, "pat").outcome()).isEqualTo(Outcome.OK);
        assertThat(provider.currentUser(TARGET, "pat"))
                .isEqualTo(
                        new CurrentUser(
                                new Identity(
                                        "11111111-2222-3333-4444-555555555555",
                                        "Alex Reviewer",
                                        false),
                                List.of()));

        List<PullRequestSummary> prs = provider.openPullRequests(TARGET, "pat");

        assertThat(prs)
                .extracting(PullRequestSummary::id, PullRequestSummary::title)
                .containsExactly(
                        tuple(42L, "Add inbox filtering"),
                        tuple(41L, "Draft keyboard navigation"),
                        tuple(39L, "Tidy theme tokens"));
        PullRequestSummary first = prs.getFirst();
        assertThat(first.state()).isEqualTo(PullRequestState.OPEN);
        assertThat(first.draft()).isFalse();
        assertThat(first.repo()).isEqualTo("sample repo");
        assertThat(first.source()).isEqualTo("feat/inbox-filter");
        assertThat(first.target()).isEqualTo("main");
        assertThat(first.commentCount()).isEqualTo(2);
        assertThat(first.updatedAt()).isEqualTo(Instant.parse("2026-12-12T08:00:00Z"));
        assertThat(first.url())
                .isEqualTo(
                        "https://dev.azure.com/sample-org/Sample%20Project/_git/sample%20repo"
                                + "/pullrequest/42");
        assertThat(first.reviewers())
                .containsExactly(
                        new Reviewer(
                                new Identity(
                                        "22222222-3333-4444-5555-666666666666",
                                        "Dana Developer",
                                        false),
                                true,
                                ReviewDecision.APPROVE),
                        new Reviewer(
                                new Identity(
                                        "77777777-8888-9999-aaaa-bbbbbbbbbbbb",
                                        "[Sample Project]\\Sample Project Team",
                                        true),
                                false,
                                ReviewDecision.WAIT));
        assertThat(prs.get(1).draft()).isTrue();
        assertThat(prs.get(1).commentCount()).isZero();
        assertThat(prs.get(2).commentCount()).isZero();
        assertThat(prs.get(2).updatedAt()).isEqualTo(Instant.parse("2026-12-01T08:30:00.5Z"));
    }

    @ParameterizedTest
    @EnumSource(
            value = Outcome.class,
            names = {"UNAUTHORIZED", "MISSING_SCOPE", "UNREACHABLE"})
    void injectsFailuresAcrossCheckCurrentUserAndPullRequests(Outcome expected) {
        provider.outcome.set(expected);

        assertThat(provider.check(TARGET, "pat").outcome()).isEqualTo(expected);
        assertThatThrownBy(() -> provider.currentUser(TARGET, "pat"))
                .isInstanceOfSatisfying(
                        ProviderFailure.class, e -> assertThat(e.getOutcome()).isEqualTo(expected));
        assertThatThrownBy(() -> provider.openPullRequests(TARGET, "pat"))
                .isInstanceOfSatisfying(
                        ProviderFailure.class, e -> assertThat(e.getOutcome()).isEqualTo(expected));
    }

    @Test
    void injectsProjectNotFoundAndThrottledWithRetryAfter() {
        provider.outcome.set(Outcome.PROJECT_NOT_FOUND);
        assertThat(provider.check(TARGET, "pat").outcome()).isEqualTo(Outcome.PROJECT_NOT_FOUND);
        assertThatThrownBy(() -> provider.openPullRequests(TARGET, "pat"))
                .isInstanceOfSatisfying(
                        ProviderFailure.class,
                        e -> assertThat(e.getOutcome()).isEqualTo(Outcome.PROJECT_NOT_FOUND));

        provider.outcome.set(Outcome.THROTTLED);
        provider.retryAfter.set(Duration.ofSeconds(45));
        assertThat(provider.check(TARGET, "pat"))
                .satisfies(c -> {
                    assertThat(c.outcome()).isEqualTo(Outcome.THROTTLED);
                    assertThat(c.retryAfter()).isEqualTo(Duration.ofSeconds(45));
                });
        assertThatThrownBy(() -> provider.openPullRequests(TARGET, "pat"))
                .isInstanceOfSatisfying(
                        ProviderFailure.class,
                        e -> {
                            assertThat(e.getOutcome()).isEqualTo(Outcome.THROTTLED);
                            assertThat(e.getRetryAfter()).isEqualTo(Duration.ofSeconds(45));
                        });
    }
}
