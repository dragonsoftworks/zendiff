package com.dragonsoftworks.zendiff.azuredevops.internal;

import static org.assertj.core.api.Assertions.assertThat;

import com.dragonsoftworks.zendiff.azuredevops.internal.DemoWorld.DemoProject;
import com.dragonsoftworks.zendiff.shared.provider.AnchorKind;
import com.dragonsoftworks.zendiff.shared.provider.ChangeKind;
import com.dragonsoftworks.zendiff.shared.provider.Comment;
import com.dragonsoftworks.zendiff.shared.provider.CommentThread;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.ContentKey;
import com.dragonsoftworks.zendiff.shared.provider.FileChange;
import com.dragonsoftworks.zendiff.shared.provider.NewThread;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestRef;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;
import com.dragonsoftworks.zendiff.shared.provider.ReviewDecision;
import com.dragonsoftworks.zendiff.shared.provider.Revision;
import com.dragonsoftworks.zendiff.shared.provider.RevisionChanges;
import com.dragonsoftworks.zendiff.shared.provider.ThreadAnchor;
import com.dragonsoftworks.zendiff.shared.provider.ThreadStatus;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * The demo data set reads cleanly through the real Azure DevOps readers, and covers the screens.
 */
class DemoWorldTest {

    private static final String SECRET = "demo-token";

    private final DemoWorld world = new DemoWorld();
    private final AzureDevOpsClient client =
            new AzureDevOpsDemoClient(
                            world,
                            new AzureDevOpsPullRequestMapperImpl(),
                            new AzureDevOpsUserMapperImpl(),
                            new AzureDevOpsThreadMapperImpl(),
                            new AzureDevOpsRevisionMapperImpl())
                    .client;

    private record PullRequestStats(int files, int skipped, int largest) {}

    @Test
    void everyPullRequestReadsEndToEnd() {
        int files = 0;
        int skipped = 0;
        int largest = 0;
        for (DemoProject project : world.projects()) {
            ConnectionTarget target = new ConnectionTarget(project.organization(), project.name());
            for (PullRequestSummary pr : client.openPullRequests(target, SECRET)) {
                PullRequestStats stats = readPullRequest(target, pr);
                files = Math.max(files, stats.files());
                skipped += stats.skipped();
                largest = Math.max(largest, stats.largest());
            }
        }
        assertThat(files).isGreaterThanOrEqualTo(60);
        assertThat(skipped).isEqualTo(1);
        assertThat(largest).isGreaterThan(1000);
    }

    private PullRequestStats readPullRequest(ConnectionTarget target, PullRequestSummary pr) {
        PullRequestRef ref = new PullRequestRef(pr.repositoryId(), pr.id());
        assertThat(client.pullRequest(target, SECRET, ref).description()).isNotBlank();
        List<Revision> revisions = client.revisions(target, SECRET, ref);
        assertThat(revisions).isNotEmpty();
        RevisionChanges changes = client.changes(target, SECRET, ref, revisions.getLast().id());
        List<String> paths = new ArrayList<>();
        int largest = 0;
        for (FileChange change : changes.files()) {
            paths.add(change.path());
            if (change.kind() != ChangeKind.DELETE) {
                largest = Math.max(largest, lines(target, ref, change.newObjectId()));
            }
            if (change.kind() != ChangeKind.ADD) {
                assertThat(client.content(target, SECRET, ref, key(change.oldObjectId())))
                        .isNotEmpty();
            }
        }
        for (CommentThread thread : client.threads(target, SECRET, ref)) {
            if (thread.anchor().path() != null) {
                assertThat(paths).contains(thread.anchor().path());
            }
        }
        return new PullRequestStats(changes.files().size(), changes.skipped(), largest);
    }

    @Test
    void theProjectsHaveTheirOwnPullRequests() {
        assertThat(world.projects())
                .extracting(DemoProject::name)
                .containsExactly("Harbor Platform", "Lumen Mobile");
        List<Integer> sizes = new ArrayList<>();
        for (DemoProject project : world.projects()) {
            sizes.add(
                    client.openPullRequests(
                                    new ConnectionTarget(project.organization(), project.name()),
                                    SECRET)
                            .size());
        }
        assertThat(sizes).containsExactly(12, 4);
    }

    @Test
    void writesAreKeptInMemoryAndReadBack() {
        DemoProject project = world.projects().getFirst();
        ConnectionTarget target = new ConnectionTarget(project.organization(), project.name());
        PullRequestSummary summary = client.openPullRequests(target, SECRET).getFirst();
        PullRequestRef ref = new PullRequestRef(summary.repositoryId(), summary.id());
        int before = client.threads(target, SECRET, ref).size();

        CommentThread general =
                client.createThread(
                        target,
                        SECRET,
                        ref,
                        new NewThread(
                                new ThreadAnchor(AnchorKind.PULL_REQUEST, null, null, null, null),
                                null,
                                null,
                                "General note"));
        CommentThread onLine =
                client.createThread(
                        target,
                        SECRET,
                        ref,
                        new NewThread(
                                new ThreadAnchor(AnchorKind.FILE, "/README.md", null, null, null),
                                "1",
                                null,
                                "File note"));
        assertThat(onLine.anchor().path()).isEqualTo("/README.md");
        assertThat(client.threads(target, SECRET, ref)).hasSize(before + 2);

        Comment reply = client.reply(target, SECRET, ref, general.id(), null, "A reply");
        assertThat(reply.body()).isEqualTo("A reply");
        client.setThreadStatus(target, SECRET, ref, general.id(), ThreadStatus.RESOLVED);
        CommentThread read =
                client.threads(target, SECRET, ref).stream()
                        .filter(t -> t.id().equals(general.id()))
                        .findFirst()
                        .orElseThrow();
        assertThat(read.comments())
                .extracting(Comment::body)
                .containsExactly("General note", "A reply");
        assertThat(read.status()).isEqualTo(ThreadStatus.RESOLVED);

        client.setDecision(
                target,
                SECRET,
                ref,
                "11111111-2222-3333-4444-555555555555",
                ReviewDecision.APPROVE);
        assertThat(
                        client.openPullRequests(target, SECRET).stream()
                                .filter(pr -> pr.id() == ref.id())
                                .findFirst()
                                .orElseThrow()
                                .reviewers())
                .anyMatch(r -> r.decision() == ReviewDecision.APPROVE);
    }

    private int lines(ConnectionTarget target, PullRequestRef ref, String objectId) {
        byte[] bytes = client.content(target, SECRET, ref, key(objectId));
        return Math.toIntExact(new String(bytes, StandardCharsets.ISO_8859_1).lines().count());
    }

    private static ContentKey key(String objectId) {
        return new ContentKey("", objectId, "");
    }
}
