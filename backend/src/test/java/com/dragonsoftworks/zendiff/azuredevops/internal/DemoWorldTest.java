package com.dragonsoftworks.zendiff.azuredevops.internal;

import static org.assertj.core.api.Assertions.assertThat;

import com.dragonsoftworks.zendiff.azuredevops.internal.DemoWorld.DemoProject;
import com.dragonsoftworks.zendiff.shared.provider.ChangeKind;
import com.dragonsoftworks.zendiff.shared.provider.CommentThread;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.ContentKey;
import com.dragonsoftworks.zendiff.shared.provider.FileChange;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestRef;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;
import com.dragonsoftworks.zendiff.shared.provider.Revision;
import com.dragonsoftworks.zendiff.shared.provider.RevisionChanges;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/** The demo data set reads cleanly through the real Azure DevOps readers, and covers the screens. */
class DemoWorldTest {

    private static final String SECRET = "demo-token";

    private final DemoWorld world = new DemoWorld();
    private final AzureDevOpsClient client = new AzureDevOpsDemoClient(world).client;

    @Test
    void everyPullRequestReadsEndToEnd() {
        int files = 0;
        int skipped = 0;
        int largest = 0;
        for (DemoProject project : world.projects()) {
            ConnectionTarget target = new ConnectionTarget(project.organization(), project.name());
            for (PullRequestSummary pr : client.openPullRequests(target, SECRET)) {
                PullRequestRef ref = new PullRequestRef(pr.repositoryId(), pr.id());
                assertThat(client.pullRequest(target, SECRET, ref).description()).isNotBlank();
                List<Revision> revisions = client.revisions(target, SECRET, ref);
                assertThat(revisions).isNotEmpty();
                RevisionChanges changes =
                        client.changes(target, SECRET, ref, revisions.getLast().id());
                List<String> paths = new ArrayList<>();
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
                files = Math.max(files, changes.files().size());
                skipped += changes.skipped();
            }
        }
        assertThat(files).isGreaterThanOrEqualTo(60);
        assertThat(skipped).isEqualTo(1);
        assertThat(largest).isGreaterThan(1000);
    }

    @Test
    void theProjectsHaveTheirOwnPullRequests() {
        assertThat(world.projects()).extracting(DemoProject::name).containsExactly("Harbor Platform", "Lumen Mobile");
        List<Integer> sizes = new ArrayList<>();
        for (DemoProject project : world.projects()) {
            sizes.add(
                    client.openPullRequests(
                                    new ConnectionTarget(project.organization(), project.name()), SECRET)
                            .size());
        }
        assertThat(sizes).containsExactly(12, 4);
    }

    private int lines(ConnectionTarget target, PullRequestRef ref, String objectId) {
        byte[] bytes = client.content(target, SECRET, ref, key(objectId));
        return (int) new String(bytes, StandardCharsets.ISO_8859_1).lines().count();
    }

    private static ContentKey key(String objectId) {
        return new ContentKey("", objectId, "");
    }
}
