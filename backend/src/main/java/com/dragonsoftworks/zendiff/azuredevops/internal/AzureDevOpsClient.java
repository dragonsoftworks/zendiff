package com.dragonsoftworks.zendiff.azuredevops.internal;

import com.dragonsoftworks.zendiff.shared.provider.Comment;
import com.dragonsoftworks.zendiff.shared.provider.CommentThread;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.ContentKey;
import com.dragonsoftworks.zendiff.shared.provider.CurrentUser;
import com.dragonsoftworks.zendiff.shared.provider.NewThread;
import com.dragonsoftworks.zendiff.shared.provider.ProjectSummary;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestDetail;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestRef;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;
import com.dragonsoftworks.zendiff.shared.provider.ReviewDecision;
import com.dragonsoftworks.zendiff.shared.provider.Revision;
import com.dragonsoftworks.zendiff.shared.provider.RevisionChanges;
import com.dragonsoftworks.zendiff.shared.provider.ThreadStatus;

import lombok.RequiredArgsConstructor;

import org.jspecify.annotations.Nullable;

import java.util.List;

/**
 * Outbound HTTP client facade for Azure DevOps REST APIs (cloud {@code dev.azure.com} and
 * on-premises collection URLs). Never logs credentials or response bodies.
 */
@RequiredArgsConstructor
public class AzureDevOpsClient {

    /**
     * API version for project and Git probes; on-premises servers may require a lower version.
     * {@code _apis/connectionData} omits {@code api-version} because Azure DevOps treats it as
     * unversioned/preview-only across cloud and Server builds.
     */
    public static final String API_VERSION = "7.1";

    private final AzureDevOpsConnectionProbe connectionProbe;
    private final AzureDevOpsProjectReader projects;
    private final AzureDevOpsPullRequestReader pullRequests;
    private final AzureDevOpsWriter writer;
    private final AzureDevOpsRevisionReader revisions;
    private final AzureDevOpsReviewThreadReader reviewThreads;
    private final AzureDevOpsContentReader contents;

    /** Verifies token, project existence, and read access to Code (Git repositories). */
    public ConnectionCheck check(ConnectionTarget target, String secret) {
        return connectionProbe.check(target, secret);
    }

    /** The projects the token can see, all pages, sorted by name. */
    public List<ProjectSummary> projects(ConnectionTarget target, String secret) {
        return projects.projects(target, secret);
    }

    /** Returns the authenticated user from {@code _apis/connectionData}. */
    public CurrentUser currentUser(ConnectionTarget target, String secret) {
        return connectionProbe.currentUser(target, secret);
    }

    /**
     * Lists all active pull requests across the project, paging internally until a short page, with
     * each one's comment count and last activity.
     */
    public List<PullRequestSummary> openPullRequests(ConnectionTarget target, String secret) {
        return pullRequests.openPullRequests(target, secret);
    }

    /** Creates a thread with its first comment. */
    public CommentThread createThread(
            ConnectionTarget target, String secret, PullRequestRef ref, NewThread thread) {
        return writer.createThread(target, secret, ref, thread);
    }

    /** Adds a comment to a thread. */
    public Comment reply(
            ConnectionTarget target,
            String secret,
            PullRequestRef ref,
            String threadId,
            @Nullable String parentId,
            String body) {
        return writer.reply(target, secret, ref, threadId, parentId, body);
    }

    /** Sets the status of a thread. */
    public void setThreadStatus(
            ConnectionTarget target,
            String secret,
            PullRequestRef ref,
            String threadId,
            ThreadStatus status) {
        writer.setThreadStatus(target, secret, ref, threadId, status);
    }

    /** Sets the vote of a reviewer. */
    public void setDecision(
            ConnectionTarget target,
            String secret,
            PullRequestRef ref,
            String reviewerId,
            ReviewDecision decision) {
        writer.setDecision(target, secret, ref, reviewerId, decision);
    }

    /** One pull request with its full description. */
    public PullRequestDetail pullRequest(
            ConnectionTarget target, String secret, PullRequestRef ref) {
        return pullRequests.detail(target, secret, ref);
    }

    /** The pushed iterations, oldest first. */
    public List<Revision> revisions(ConnectionTarget target, String secret, PullRequestRef ref) {
        return revisions.revisions(target, secret, ref);
    }

    /** The files an iteration changes against the merge base, all pages. */
    public RevisionChanges changes(
            ConnectionTarget target, String secret, PullRequestRef ref, String revisionId) {
        return revisions.changes(target, secret, ref, revisionId);
    }

    /** All comment threads with anchors, statuses and comments. */
    public List<CommentThread> threads(ConnectionTarget target, String secret, PullRequestRef ref) {
        return reviewThreads.threads(target, secret, ref);
    }

    /** Raw file bytes, capped at 10 MB. */
    public byte[] content(
            ConnectionTarget target, String secret, PullRequestRef ref, ContentKey key) {
        return contents.content(target, secret, ref, key);
    }
}
