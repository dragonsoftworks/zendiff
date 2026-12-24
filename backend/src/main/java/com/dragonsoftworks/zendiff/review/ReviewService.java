package com.dragonsoftworks.zendiff.review;

import com.dragonsoftworks.zendiff.core.BoundedFanOut;
import com.dragonsoftworks.zendiff.review.internal.ObjectIds;
import com.dragonsoftworks.zendiff.review.internal.ProviderAccess;
import com.dragonsoftworks.zendiff.review.internal.ProviderSession;
import com.dragonsoftworks.zendiff.review.internal.PullRequestMapper;
import com.dragonsoftworks.zendiff.review.internal.ReviewMapper;
import com.dragonsoftworks.zendiff.review.internal.ReviewStateService;
import com.dragonsoftworks.zendiff.shared.provider.CommentThread;
import com.dragonsoftworks.zendiff.shared.provider.CurrentUser;
import com.dragonsoftworks.zendiff.shared.provider.FileChange;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestDetail;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProvider;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestRef;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;
import com.dragonsoftworks.zendiff.shared.provider.ReviewDecision;
import com.dragonsoftworks.zendiff.shared.provider.Reviewer;
import com.dragonsoftworks.zendiff.shared.provider.Revision;
import com.dragonsoftworks.zendiff.shared.provider.RevisionChanges;

import lombok.RequiredArgsConstructor;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;
import java.util.concurrent.Future;

/**
 * Loads pull requests from the active connection; carries no transaction. The calls of one view run
 * in parallel; when one fails the others are cancelled.
 */
@Service
@RequiredArgsConstructor
public class ReviewService {

    private static final int LIST_FAN_OUT = 2;
    private static final int REVIEW_FAN_OUT = 4;

    private final ProviderAccess access;
    private final PullRequestMapper mapper;
    private final ReviewMapper reviewMapper;
    private final ReviewStateService state;

    /**
     * Lists the open pull requests of the active connection; fails when none is active or the
     * provider is unreachable.
     */
    public List<PullRequestResponse> openPullRequests() {
        ProviderSession session = access.session();
        BoundedFanOut fanOut = BoundedFanOut.of(LIST_FAN_OUT);
        Future<CurrentUser> user =
                fanOut.fork(
                        () -> session.provider().currentUser(session.target(), session.secret()));
        Future<List<PullRequestSummary>> pullRequests =
                fanOut.fork(() ->
                        session.provider().openPullRequests(session.target(), session.secret()));
        access.join(session, fanOut);
        String userId = user.resultNow().identity().id();
        return pullRequests.resultNow().stream().map(pr -> toResponse(pr, userId)).toList();
    }

    /**
     * One pull request with its revisions, the latest revision's files, threads and viewed marks.
     */
    public PullRequestReviewResponse review(PullRequestRef ref) {
        ProviderSession session = access.session();
        PullRequestProvider provider = session.provider();
        BoundedFanOut fanOut = BoundedFanOut.of(REVIEW_FAN_OUT);
        Future<PullRequestDetail> detail =
                fanOut.fork(() -> provider.pullRequest(session.target(), session.secret(), ref));
        Future<List<Revision>> revisions =
                fanOut.fork(() -> provider.revisions(session.target(), session.secret(), ref));
        Future<List<CommentThread>> threads =
                fanOut.fork(() -> provider.threads(session.target(), session.secret(), ref));
        Future<CurrentUser> user =
                fanOut.fork(() -> provider.currentUser(session.target(), session.secret()));
        access.join(session, fanOut);

        List<Revision> all = revisions.resultNow();
        String latestId = all.isEmpty() ? null : all.getLast().id();
        RevisionChanges changes =
                all.isEmpty()
                        ? new RevisionChanges("", List.of(), 0)
                        : access.call(
                                session,
                                () ->
                                        provider.changes(
                                                session.target(),
                                                session.secret(),
                                                ref,
                                                all.getLast().id()));
        List<FileChange> files = changes.files();
        Map<String, String> marks = state.viewedObjectIds(session.connectionId(), ref);
        String userId = user.resultNow().identity().id();
        PullRequestSummary summary = detail.resultNow().summary();
        return new PullRequestReviewResponse(
                mapper.toDetail(
                        summary,
                        detail.resultNow().description(),
                        isMine(summary, userId),
                        myDecision(summary, userId)),
                all.stream().map(reviewMapper::toResponse).toList(),
                latestId,
                files.stream().map(reviewMapper::toResponse).toList(),
                changes.skipped(),
                threads.resultNow().stream().map(reviewMapper::toResponse).toList(),
                files.stream().filter(f -> isViewed(f, marks)).map(FileChange::path).toList());
    }

    /** Viewed means a mark exists whose object id equals the file's current one. */
    private static boolean isViewed(FileChange file, Map<String, String> marks) {
        String current = file.newObjectId() != null ? file.newObjectId() : file.oldObjectId();
        String marked = marks.get(file.path());
        return current != null && marked != null && marked.equals(ObjectIds.normalize(current));
    }

    private PullRequestResponse toResponse(PullRequestSummary pr, String userId) {
        return mapper.toResponse(
                pr, isMine(pr, userId), myDecision(pr, userId), awaitingMyVote(pr, userId));
    }

    private static boolean isMine(PullRequestSummary pr, String userId) {
        return sameUser(userId, pr.author().id());
    }

    private static boolean sameUser(@Nullable String userId, @Nullable String otherId) {
        return userId != null
                && !userId.isBlank()
                && otherId != null
                && userId.equalsIgnoreCase(otherId);
    }

    /** True when the user is a required reviewer by name (not a group) who has not voted. */
    private static boolean awaitingMyVote(PullRequestSummary pr, String userId) {
        return !isMine(pr, userId)
                && pr.reviewers().stream()
                        .anyMatch(r ->
                                !r.identity().isGroup()
                                        && sameUser(userId, r.identity().id())
                                        && Boolean.TRUE.equals(r.isRequired())
                                        && r.decision() == ReviewDecision.RESET);
    }

    /** The current user's decision as a reviewer; {@code RESET} and no entry both mean none. */
    private static @Nullable ReviewDecision myDecision(PullRequestSummary pr, String userId) {
        return pr.reviewers().stream()
                .filter(r -> sameUser(userId, r.identity().id()))
                .map(Reviewer::decision)
                .filter(d -> d != ReviewDecision.RESET)
                .findFirst()
                .orElse(null);
    }
}
