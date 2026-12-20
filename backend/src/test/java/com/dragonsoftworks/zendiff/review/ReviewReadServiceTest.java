package com.dragonsoftworks.zendiff.review;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.dragonsoftworks.zendiff.connections.ActiveConnection;
import com.dragonsoftworks.zendiff.connections.ActiveConnectionService;
import com.dragonsoftworks.zendiff.connections.FakeProvider;
import com.dragonsoftworks.zendiff.review.internal.ProviderAccess;
import com.dragonsoftworks.zendiff.review.internal.PullRequestMapperImpl;
import com.dragonsoftworks.zendiff.review.internal.ReviewMapperImpl;
import com.dragonsoftworks.zendiff.review.internal.ReviewStateService;
import com.dragonsoftworks.zendiff.shared.provider.ChangeKind;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.FileChange;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestRef;
import com.dragonsoftworks.zendiff.shared.provider.RevisionChanges;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/** The review view: latest revision, viewed marks invalidated by object id, empty pull request. */
class ReviewReadServiceTest {

    private static final PullRequestRef REF = new PullRequestRef("repo-1", 7);
    private static final UUID CONNECTION = UUID.randomUUID();

    private final FakeProvider provider = new FakeProvider();
    private final ReviewStateService state = mock(ReviewStateService.class);
    private final ReviewService service;

    ReviewReadServiceTest() {
        ActiveConnectionService connections = mock(ActiveConnectionService.class);
        when(connections.active())
                .thenReturn(
                        Optional.of(
                                new ActiveConnection(
                                        CONNECTION,
                                        ProviderKind.AZURE_DEVOPS,
                                        new ConnectionTarget("https://dev.azure.com/acme", "Web"),
                                        "pat-123")));
        service =
                new ReviewService(
                        new ProviderAccess(List.of(provider), connections),
                        new PullRequestMapperImpl(),
                        new ReviewMapperImpl(),
                        state);
        provider.detail.set(ReviewFixtures.detail());
    }

    @Test
    void loadsLatestRevisionFilesThreadsAndViewedInOneResponse() {
        provider.revisionList.addAll(
                List.of(ReviewFixtures.revision(1), ReviewFixtures.revision(2)));
        provider.changesByRevision.put(
                "r2",
                new RevisionChanges(
                        "r2",
                        List.of(
                                ReviewFixtures.modified("src/a.ts", "aaa", "BBB"),
                                ReviewFixtures.modified("src/b.ts", "ccc", "ddd")),
                        2));
        provider.threadList.add(ReviewFixtures.lineThread("t1"));
        when(state.viewedObjectIds(CONNECTION, REF))
                .thenReturn(Map.of("src/a.ts", "bbb", "src/b.ts", "stale"));

        PullRequestReviewResponse response = service.review(REF);

        assertThat(response.revisionId()).isEqualTo("r2");
        assertThat(response.revisions())
                .extracting(RevisionResponse::id)
                .containsExactly("r1", "r2");
        assertThat(response.files())
                .extracting(FileChangeResponse::path)
                .containsExactly("src/a.ts", "src/b.ts");
        assertThat(response.skippedFiles()).isEqualTo(2);
        assertThat(response.threads()).extracting(CommentThreadResponse::id).containsExactly("t1");
        assertThat(response.pullRequest().description()).isEqualTo("Full **markdown** description");
        assertThat(response.pullRequest().title()).isEqualTo("Add review");
        assertThat(response.viewed()).containsExactly("src/a.ts");
    }

    @Test
    void deletedFileIsViewedByItsOldObjectId() {
        provider.revisionList.add(ReviewFixtures.revision(1));
        provider.changesByRevision.put(
                "r1",
                new RevisionChanges(
                        "r1",
                        List.of(
                                new FileChange(
                                        "gone.ts", null, ChangeKind.DELETE, "abc", null, null),
                                new FileChange(
                                        "noid.ts", null, ChangeKind.MODIFY, null, null, null)),
                        0));
        when(state.viewedObjectIds(CONNECTION, REF))
                .thenReturn(Map.of("gone.ts", "abc", "noid.ts", "x"));

        assertThat(service.review(REF).viewed()).containsExactly("gone.ts");
    }

    @Test
    void pullRequestWithoutRevisionsHasNoFilesAndNoRevisionId() {
        PullRequestReviewResponse response = service.review(REF);

        assertThat(response.revisionId()).isNull();
        assertThat(response.files()).isEmpty();
        assertThat(response.skippedFiles()).isZero();
        assertThat(response.viewed()).isEmpty();
    }
}
