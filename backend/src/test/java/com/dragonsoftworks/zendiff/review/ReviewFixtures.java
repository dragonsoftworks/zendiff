package com.dragonsoftworks.zendiff.review;

import com.dragonsoftworks.zendiff.shared.anchoring.Side;
import com.dragonsoftworks.zendiff.shared.provider.AnchorKind;
import com.dragonsoftworks.zendiff.shared.provider.ChangeKind;
import com.dragonsoftworks.zendiff.shared.provider.Comment;
import com.dragonsoftworks.zendiff.shared.provider.CommentThread;
import com.dragonsoftworks.zendiff.shared.provider.FileChange;
import com.dragonsoftworks.zendiff.shared.provider.Identity;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestDetail;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestState;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;
import com.dragonsoftworks.zendiff.shared.provider.Revision;
import com.dragonsoftworks.zendiff.shared.provider.ThreadAnchor;
import com.dragonsoftworks.zendiff.shared.provider.ThreadStatus;

import java.time.Instant;
import java.util.List;

/** Sample review data shared by the review tests. */
public final class ReviewFixtures {

    public static final Instant T0 = Instant.parse("2026-12-10T09:15:30Z");

    private ReviewFixtures() {}

    public static PullRequestDetail detail() {
        var summary =
                new PullRequestSummary(
                        7L,
                        "Add review",
                        false,
                        PullRequestState.OPEN,
                        "repo-1",
                        "web",
                        new Identity("u-1", "Alex", false),
                        List.of(),
                        "feat/review",
                        "main",
                        T0,
                        T0,
                        2,
                        "https://dev.azure.com/acme/Web/_git/web/pullrequest/7");
        return new PullRequestDetail(summary, "Full **markdown** description");
    }

    public static Revision revision(int ordinal) {
        return new Revision("r" + ordinal, ordinal, "base", "head" + ordinal, null, T0);
    }

    public static FileChange modified(String path, String oldId, String newId) {
        return new FileChange(path, null, ChangeKind.MODIFY, oldId, newId, "9");
    }

    public static CommentThread lineThread(String id) {
        return new CommentThread(
                id,
                new ThreadAnchor(AnchorKind.LINE, "src/a.ts", Side.RIGHT, 3, 4),
                "r2",
                ThreadStatus.OPEN,
                true,
                List.of(
                        new Comment(
                                "c1",
                                null,
                                new Identity("u-2", "Sam", false),
                                "Looks odd",
                                T0,
                                T0,
                                false)),
                T0);
    }
}
