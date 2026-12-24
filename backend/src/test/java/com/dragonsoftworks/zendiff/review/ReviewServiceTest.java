package com.dragonsoftworks.zendiff.review;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.dragonsoftworks.zendiff.connections.ActiveConnection;
import com.dragonsoftworks.zendiff.connections.ActiveConnectionService;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.CurrentUser;
import com.dragonsoftworks.zendiff.shared.provider.Identity;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProvider;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestState;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;
import com.dragonsoftworks.zendiff.shared.provider.ReviewDecision;
import com.dragonsoftworks.zendiff.shared.provider.Reviewer;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

class ReviewServiceTest {

    static final ConnectionTarget TARGET =
            new ConnectionTarget("https://dev.azure.com/acme", "Web");
    static final UUID CONNECTION_ID = UUID.fromString("00000000-0000-7000-8000-000000000001");
    static final ActiveConnection ACTIVE =
            new ActiveConnection(CONNECTION_ID, ProviderKind.AZURE_DEVOPS, TARGET, "pat-123");
    static final Instant CREATED = Instant.parse("2026-12-10T09:15:30Z");
    static final Instant UPDATED = Instant.parse("2026-12-11T10:00:00Z");

    private final PullRequestProvider provider = mock(PullRequestProvider.class);
    private final ActiveConnectionService connections = mock(ActiveConnectionService.class);
    private final ReviewService service =
            ReviewTestSupport.reviewService(List.of(provider), connections);

    static CurrentUser user(String id) {
        return new CurrentUser(new Identity(id, "Me", false), List.of());
    }

    static PullRequestSummary summary(long id, String authorId) {
        return new PullRequestSummary(
                id,
                "PR " + id,
                false,
                PullRequestState.OPEN,
                "repo-id",
                "web",
                new Identity(authorId, "Author " + id, false),
                List.of(
                        new Reviewer(
                                new Identity("team-1", "Web Team", true),
                                true,
                                ReviewDecision.WAIT)),
                "feat/a",
                "main",
                CREATED,
                UPDATED,
                3,
                "https://dev.azure.com/acme/Web/_git/web/pullrequest/" + id);
    }

    private void activeWith(CurrentUser user, List<PullRequestSummary> prs) {
        when(provider.kind()).thenReturn(ProviderKind.AZURE_DEVOPS);
        when(connections.active()).thenReturn(Optional.of(ACTIVE));
        when(provider.currentUser(TARGET, "pat-123")).thenReturn(user);
        when(provider.openPullRequests(TARGET, "pat-123")).thenReturn(prs);
    }

    @Test
    void returnsMappedPullRequestsWithMineFlagIgnoringIdCase() {
        activeWith(user("User-ABC"), List.of(summary(1L, "user-abc"), summary(2L, "user-xyz")));

        List<PullRequestResponse> result = service.openPullRequests();

        assertThat(result)
                .containsExactly(
                        new PullRequestResponse(
                                1L,
                                "PR 1",
                                false,
                                PullRequestState.OPEN,
                                "repo-id",
                                "web",
                                new Identity("user-abc", "Author 1", false),
                                List.of(
                                        new Reviewer(
                                                new Identity("team-1", "Web Team", true),
                                                true,
                                                ReviewDecision.WAIT)),
                                "feat/a",
                                "main",
                                CREATED,
                                UPDATED,
                                3,
                                true,
                                null,
                                false,
                                "https://dev.azure.com/acme/Web/_git/web/pullrequest/1"),
                        new PullRequestResponse(
                                2L,
                                "PR 2",
                                false,
                                PullRequestState.OPEN,
                                "repo-id",
                                "web",
                                new Identity("user-xyz", "Author 2", false),
                                List.of(
                                        new Reviewer(
                                                new Identity("team-1", "Web Team", true),
                                                true,
                                                ReviewDecision.WAIT)),
                                "feat/a",
                                "main",
                                CREATED,
                                UPDATED,
                                3,
                                false,
                                null,
                                false,
                                "https://dev.azure.com/acme/Web/_git/web/pullrequest/2"));
    }

    @Test
    void reportsTheCurrentUsersOwnDecisionAsAReviewer() {
        PullRequestSummary base = summary(1L, "user-xyz");
        PullRequestSummary approved = withReviewers(base, ReviewDecision.APPROVE);
        PullRequestSummary reset = withReviewers(base, ReviewDecision.RESET);
        activeWith(user("ME"), List.of(approved, reset, base));

        assertThat(service.openPullRequests())
                .extracting(PullRequestResponse::myDecision)
                .containsExactly(ReviewDecision.APPROVE, null, null);
    }

    @Test
    void flagsOnlyRequiredByNameReviewersWhoHaveNotVoted() {
        PullRequestSummary base = summary(1L, "user-xyz");
        PullRequestSummary requiredNone = reviewedBy(base, "me", false, true, ReviewDecision.RESET);
        PullRequestSummary optional = reviewedBy(base, "me", false, false, ReviewDecision.RESET);
        PullRequestSummary voted = reviewedBy(base, "me", false, true, ReviewDecision.APPROVE);
        PullRequestSummary group = reviewedBy(base, "me", true, true, ReviewDecision.RESET);
        PullRequestSummary authored =
                reviewedBy(summary(6L, "me"), "me", false, true, ReviewDecision.RESET);
        activeWith(user("ME"), List.of(requiredNone, optional, voted, group, authored, base));
        assertThat(service.openPullRequests())
                .extracting(PullRequestResponse::awaitingMyVote)
                .containsExactly(true, false, false, false, false, false);
    }

    private static PullRequestSummary reviewedBy(
            PullRequestSummary pr,
            String id,
            boolean group,
            boolean required,
            ReviewDecision decision) {
        return new PullRequestSummary(
                pr.id(),
                pr.title(),
                pr.draft(),
                pr.state(),
                pr.repositoryId(),
                pr.repo(),
                pr.author(),
                List.of(new Reviewer(new Identity(id, "Me", group), required, decision)),
                pr.source(),
                pr.target(),
                pr.createdAt(),
                pr.updatedAt(),
                pr.commentCount(),
                pr.url());
    }

    private static PullRequestSummary withReviewers(PullRequestSummary pr, ReviewDecision mine) {
        return new PullRequestSummary(
                pr.id(),
                pr.title(),
                pr.draft(),
                pr.state(),
                pr.repositoryId(),
                pr.repo(),
                pr.author(),
                List.of(
                        new Reviewer(
                                new Identity("team-1", "Web Team", true),
                                true,
                                ReviewDecision.WAIT),
                        new Reviewer(new Identity("me", "Me", false), false, mine)),
                pr.source(),
                pr.target(),
                pr.createdAt(),
                pr.updatedAt(),
                pr.commentCount(),
                pr.url());
    }

    @Test
    void blankOrMissingIdsAreNeverMine() {
        activeWith(user(""), List.of(summary(1L, ""), summary(2L, "user-abc"), summary(3L, null)));
        assertThat(service.openPullRequests())
                .extracting(PullRequestResponse::mine)
                .containsExactly(false, false, false);

        activeWith(
                user(null), List.of(summary(1L, ""), summary(2L, "user-abc"), summary(3L, null)));
        assertThat(service.openPullRequests())
                .extracting(PullRequestResponse::mine)
                .containsExactly(false, false, false);
    }

    @Test
    void emptyInboxIsAnEmptyList() {
        activeWith(user("user-abc"), List.of());

        assertThat(service.openPullRequests()).isEmpty();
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
                        Optional.of(
                                new ActiveConnection(
                                        CONNECTION_ID, ProviderKind.AZURE_DEVOPS, TARGET, "")));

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
    void throws502ReviewUnavailableWhenProviderIsUnknown() {
        ReviewService noProviders = ReviewTestSupport.reviewService(List.of(), connections);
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
