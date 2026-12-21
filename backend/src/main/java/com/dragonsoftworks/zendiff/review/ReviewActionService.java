package com.dragonsoftworks.zendiff.review;

import com.dragonsoftworks.zendiff.review.internal.ProviderAccess;
import com.dragonsoftworks.zendiff.review.internal.ProviderSession;
import com.dragonsoftworks.zendiff.review.internal.ReviewMapper;
import com.dragonsoftworks.zendiff.shared.provider.AnchorKind;
import com.dragonsoftworks.zendiff.shared.provider.NewThread;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestRef;
import com.dragonsoftworks.zendiff.shared.provider.ReviewDecision;
import com.dragonsoftworks.zendiff.shared.provider.ThreadAnchor;
import com.dragonsoftworks.zendiff.shared.provider.ThreadStatus;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;

/** Writes to the provider: threads, replies, thread status and the reviewer decision. */
@Service
@RequiredArgsConstructor
public class ReviewActionService {

    private final ProviderAccess access;
    private final ReviewMapper mapper;

    /** Opens a comment thread on the pull request; fails when the provider refuses. */
    public CommentThreadResponse createThread(PullRequestRef ref, NewThreadRequest request) {
        ProviderSession session = access.session();
        var newThread =
                new NewThread(
                        anchor(request),
                        request.revisionId(),
                        request.trackingId(),
                        request.body());
        return mapper.toResponse(
                access.call(
                        session,
                        () ->
                                session.provider()
                                        .createThread(
                                                session.target(),
                                                session.secret(),
                                                ref,
                                                newThread)));
    }

    /**
     * Adds a reply to an existing thread; fails when the thread is unknown or the provider refuses.
     */
    public CommentResponse reply(PullRequestRef ref, String threadId, ReplyRequest request) {
        ProviderSession session = access.session();
        return mapper.toResponse(
                access.call(
                        session,
                        () ->
                                session.provider()
                                        .reply(
                                                session.target(),
                                                session.secret(),
                                                ref,
                                                threadId,
                                                request.parentId(),
                                                request.body())));
    }

    /** Sets a thread status; 422 when the provider has no thread status. */
    public void setThreadStatus(PullRequestRef ref, String threadId, ThreadStatus status) {
        ProviderSession session = access.session();
        if (!session.provider().capabilities().threadStatus()) {
            throw new ReviewInvalid(
                    "review.thread-status-unsupported",
                    "The provider has no thread status",
                    "status");
        }
        access.run(
                session,
                () ->
                        session.provider()
                                .setThreadStatus(
                                        session.target(), session.secret(), ref, threadId, status));
    }

    /** Sets the current user's decision; 422 when the provider does not offer it. */
    public void setDecision(PullRequestRef ref, ReviewDecision decision) {
        ProviderSession session = access.session();
        if (!session.provider().capabilities().decisionOptions().contains(decision)) {
            throw new ReviewInvalid(
                    "review.decision-unsupported",
                    "The provider does not offer the decision " + decision,
                    "decision");
        }
        access.run(
                session,
                () -> {
                    String userId =
                            session.provider()
                                    .currentUser(session.target(), session.secret())
                                    .identity()
                                    .id();
                    session.provider()
                            .setDecision(session.target(), session.secret(), ref, userId, decision);
                });
    }

    private static ThreadAnchor anchor(NewThreadRequest request) {
        if (!ThreadAnchor.isValid(
                request.kind(),
                request.path(),
                request.side(),
                request.startLine(),
                request.endLine())) {
            throw new ReviewInvalid(
                    "review.invalid-anchor",
                    request.kind() == AnchorKind.LINE
                            ? "A line anchor needs a path, a side and 1 <= startLine <= endLine"
                            : "The anchor carries fields its kind does not allow",
                    "kind");
        }
        return new ThreadAnchor(
                request.kind(),
                request.path(),
                request.side(),
                request.startLine(),
                request.endLine());
    }
}
