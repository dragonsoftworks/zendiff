package com.dragonsoftworks.zendiff.shared.provider;

import org.jspecify.annotations.Nullable;

import java.util.List;

/** One pull request provider; implementations are Spring beans in their own module. */
public interface PullRequestProvider {

    /** The kind stored with a connection. */
    ProviderKind kind();

    /** Name shown in the provider select, for example {@code Azure DevOps}. */
    String displayName();

    /** What this provider supports, including the ways it accepts a credential. */
    Capabilities capabilities();

    /** Example URLs, token page and scope names for the connection form and scope errors. */
    ProviderGuide guide();

    /** Checks the secret against the server and project; never throws for a rejected check. */
    ConnectionCheck check(ConnectionTarget target, String secret);

    /**
     * Lists the projects the secret can see on the server, sorted by name; the target's project is
     * ignored. A rejected call throws {@link ProviderFailure}.
     */
    List<ProjectSummary> projects(ConnectionTarget target, String secret);

    /** Lists all open pull requests for the target; provider paging stays internal. */
    List<PullRequestSummary> openPullRequests(ConnectionTarget target, String secret);

    /** Returns the authenticated user and its group ids for the credential. */
    CurrentUser currentUser(ConnectionTarget target, String secret);

    /** Returns one pull request with its full description. */
    PullRequestDetail pullRequest(ConnectionTarget target, String secret, PullRequestRef ref);

    /** Lists the pushed revisions, oldest first. */
    List<Revision> revisions(ConnectionTarget target, String secret, PullRequestRef ref);

    /** Returns the files changed by a revision, cumulative against the base. */
    RevisionChanges changes(
            ConnectionTarget target, String secret, PullRequestRef ref, String revisionId);

    /** Lists the discussion threads, deleted comments dropped. */
    List<CommentThread> threads(ConnectionTarget target, String secret, PullRequestRef ref);

    /** Fetches the raw bytes of one file version. */
    byte[] content(ConnectionTarget target, String secret, PullRequestRef ref, ContentKey key);

    /** Creates a thread with its first comment and returns it. */
    CommentThread createThread(
            ConnectionTarget target, String secret, PullRequestRef ref, NewThread thread);

    /** Adds a comment to a thread, as a reply to {@code parentId} when given. */
    Comment reply(
            ConnectionTarget target,
            String secret,
            PullRequestRef ref,
            String threadId,
            @Nullable String parentId,
            String body);

    /** Sets the status of a thread. */
    void setThreadStatus(
            ConnectionTarget target,
            String secret,
            PullRequestRef ref,
            String threadId,
            ThreadStatus status);

    /** Sets the decision of a reviewer. */
    void setDecision(
            ConnectionTarget target,
            String secret,
            PullRequestRef ref,
            String reviewerId,
            ReviewDecision decision);
}
