package com.dragonsoftworks.zendiff.azuredevops;

import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsClient;
import com.dragonsoftworks.zendiff.shared.provider.Capabilities;
import com.dragonsoftworks.zendiff.shared.provider.Comment;
import com.dragonsoftworks.zendiff.shared.provider.CommentThread;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.ContentKey;
import com.dragonsoftworks.zendiff.shared.provider.CredentialKind;
import com.dragonsoftworks.zendiff.shared.provider.CurrentUser;
import com.dragonsoftworks.zendiff.shared.provider.MarkdownFlavor;
import com.dragonsoftworks.zendiff.shared.provider.NewThread;
import com.dragonsoftworks.zendiff.shared.provider.ProjectSummary;
import com.dragonsoftworks.zendiff.shared.provider.ProviderGuide;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestDetail;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProvider;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestRef;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;
import com.dragonsoftworks.zendiff.shared.provider.ReviewDecision;
import com.dragonsoftworks.zendiff.shared.provider.Revision;
import com.dragonsoftworks.zendiff.shared.provider.RevisionChanges;
import com.dragonsoftworks.zendiff.shared.provider.ThreadStatus;

import lombok.RequiredArgsConstructor;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;

import java.util.List;

/**
 * Azure DevOps implementation of {@link PullRequestProvider}; makes no database calls and carries
 * no transaction.
 */
@Service
@RequiredArgsConstructor
public class AzureDevOpsService implements PullRequestProvider {

    static final String DISPLAY_NAME = "Azure DevOps";

    /** Threads carry a status, multi-line anchors and suggestions; no pending reviews. */
    static final Capabilities CAPABILITIES =
            new Capabilities(
                    true,
                    true,
                    true,
                    true,
                    List.of(
                            ReviewDecision.APPROVE,
                            ReviewDecision.APPROVE_WITH_SUGGESTIONS,
                            ReviewDecision.WAIT,
                            ReviewDecision.REJECT,
                            ReviewDecision.RESET),
                    false,
                    true,
                    MarkdownFlavor.COMMONMARK,
                    List.of(CredentialKind.PERSONAL_ACCESS_TOKEN));

    /** Cloud organization URL and an on-premises collection URL; one scope: Code. */
    static final ProviderGuide GUIDE =
            new ProviderGuide(
                    List.of(
                            "https://dev.azure.com/your-organization",
                            "https://devops.example.com/tfs/DefaultCollection"),
                    ProviderGuide.SERVER_URL + "/_usersSettings/tokens",
                    List.of("Code (Read & Write)"));

    private final AzureDevOpsClient client;

    @Override
    public ProviderKind kind() {
        return ProviderKind.AZURE_DEVOPS;
    }

    @Override
    public String displayName() {
        return DISPLAY_NAME;
    }

    @Override
    public Capabilities capabilities() {
        return CAPABILITIES;
    }

    @Override
    public ProviderGuide guide() {
        return GUIDE;
    }

    @Override
    public ConnectionCheck check(ConnectionTarget target, String secret) {
        return client.check(target, secret);
    }

    @Override
    public List<ProjectSummary> projects(ConnectionTarget target, String secret) {
        return client.projects(target, secret);
    }

    @Override
    public List<PullRequestSummary> openPullRequests(ConnectionTarget target, String secret) {
        return client.openPullRequests(target, secret);
    }

    @Override
    public CurrentUser currentUser(ConnectionTarget target, String secret) {
        return client.currentUser(target, secret);
    }

    @Override
    public PullRequestDetail pullRequest(
            ConnectionTarget target, String secret, PullRequestRef ref) {
        return client.pullRequest(target, secret, ref);
    }

    @Override
    public List<Revision> revisions(ConnectionTarget target, String secret, PullRequestRef ref) {
        return client.revisions(target, secret, ref);
    }

    @Override
    public RevisionChanges changes(
            ConnectionTarget target, String secret, PullRequestRef ref, String revisionId) {
        return client.changes(target, secret, ref, revisionId);
    }

    @Override
    public List<CommentThread> threads(ConnectionTarget target, String secret, PullRequestRef ref) {
        return client.threads(target, secret, ref);
    }

    @Override
    public byte[] content(
            ConnectionTarget target, String secret, PullRequestRef ref, ContentKey key) {
        return client.content(target, secret, ref, key);
    }

    @Override
    public CommentThread createThread(
            ConnectionTarget target, String secret, PullRequestRef ref, NewThread thread) {
        return client.createThread(target, secret, ref, thread);
    }

    @Override
    public Comment reply(
            ConnectionTarget target,
            String secret,
            PullRequestRef ref,
            String threadId,
            @Nullable String parentId,
            String body) {
        return client.reply(target, secret, ref, threadId, parentId, body);
    }

    @Override
    public void setThreadStatus(
            ConnectionTarget target,
            String secret,
            PullRequestRef ref,
            String threadId,
            ThreadStatus status) {
        client.setThreadStatus(target, secret, ref, threadId, status);
    }

    @Override
    public void setDecision(
            ConnectionTarget target,
            String secret,
            PullRequestRef ref,
            String reviewerId,
            ReviewDecision decision) {
        client.setDecision(target, secret, ref, reviewerId, decision);
    }
}
