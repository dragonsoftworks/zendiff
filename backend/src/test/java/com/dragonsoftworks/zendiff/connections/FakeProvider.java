package com.dragonsoftworks.zendiff.connections;

import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsFixtureClient;
import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsService;
import com.dragonsoftworks.zendiff.shared.provider.Capabilities;
import com.dragonsoftworks.zendiff.shared.provider.Comment;
import com.dragonsoftworks.zendiff.shared.provider.CommentThread;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.ContentKey;
import com.dragonsoftworks.zendiff.shared.provider.CurrentUser;
import com.dragonsoftworks.zendiff.shared.provider.Identity;
import com.dragonsoftworks.zendiff.shared.provider.NewThread;
import com.dragonsoftworks.zendiff.shared.provider.ProjectSummary;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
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

import org.jspecify.annotations.Nullable;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Test provider backed by the Azure DevOps JSON fixtures mapped through the production Azure DevOps
 * probe, readers and mapping code. Supports injecting failures via {@link #outcome} and {@link
 * #retryAfter}.
 */
public class FakeProvider implements PullRequestProvider {

    private final AzureDevOpsFixtureClient fixtures = new AzureDevOpsFixtureClient();
    private final AzureDevOpsService azureDevOps = new AzureDevOpsService(fixtures.client);

    public final AtomicReference<Outcome> outcome = fixtures.outcome;
    public final AtomicReference<Duration> retryAfter = fixtures.retryAfter;
    public final AtomicReference<String> lastSecret = new AtomicReference<>();
    public final AtomicReference<String> lastProjectsUrl = new AtomicReference<>();
    public final AtomicInteger calls = new AtomicInteger();

    /** In-memory review data; tests replace or fill these before calling. */
    public final AtomicReference<PullRequestDetail> detail = new AtomicReference<>();

    public final List<Revision> revisionList = new CopyOnWriteArrayList<>();
    public final Map<String, RevisionChanges> changesByRevision = new ConcurrentHashMap<>();
    public final List<CommentThread> threadList = new CopyOnWriteArrayList<>();
    public final Map<String, byte[]> contents = new ConcurrentHashMap<>();
    public final AtomicInteger contentCalls = new AtomicInteger();
    public final Map<String, ThreadStatus> statuses = new ConcurrentHashMap<>();
    public final Map<String, ReviewDecision> decisions = new ConcurrentHashMap<>();

    /** When set, replaces the capabilities the provider reports. */
    public final AtomicReference<Capabilities> capabilitiesOverride = new AtomicReference<>();

    /** When set, every review call throws it. */
    public final AtomicReference<ProviderFailure> failure = new AtomicReference<>();

    private final AtomicInteger ids = new AtomicInteger(100);

    @Override
    public ProviderKind kind() {
        return azureDevOps.kind();
    }

    @Override
    public Capabilities capabilities() {
        Capabilities override = capabilitiesOverride.get();
        return override != null ? override : azureDevOps.capabilities();
    }

    @Override
    public ProviderGuide guide() {
        return azureDevOps.guide();
    }

    @Override
    public String displayName() {
        return azureDevOps.displayName();
    }

    @Override
    public ConnectionCheck check(ConnectionTarget target, String secret) {
        calls.incrementAndGet();
        lastSecret.set(secret);
        return fixtures.check(target, secret);
    }

    @Override
    public List<ProjectSummary> projects(ConnectionTarget target, String secret) {
        calls.incrementAndGet();
        lastSecret.set(secret);
        lastProjectsUrl.set(target.serverUrl());
        return fixtures.projects(target, secret);
    }

    @Override
    public List<PullRequestSummary> openPullRequests(ConnectionTarget target, String secret) {
        calls.incrementAndGet();
        lastSecret.set(secret);
        return fixtures.openPullRequests(target, secret);
    }

    @Override
    public CurrentUser currentUser(ConnectionTarget target, String secret) {
        calls.incrementAndGet();
        lastSecret.set(secret);
        return fixtures.currentUser(target, secret);
    }

    @Override
    public PullRequestDetail pullRequest(
            ConnectionTarget target, String secret, PullRequestRef ref) {
        record(secret);
        return detail.get();
    }

    @Override
    public List<Revision> revisions(ConnectionTarget target, String secret, PullRequestRef ref) {
        record(secret);
        return List.copyOf(revisionList);
    }

    @Override
    public RevisionChanges changes(
            ConnectionTarget target, String secret, PullRequestRef ref, String revisionId) {
        record(secret);
        return changesByRevision.getOrDefault(
                revisionId, new RevisionChanges(revisionId, List.of(), 0));
    }

    @Override
    public List<CommentThread> threads(ConnectionTarget target, String secret, PullRequestRef ref) {
        record(secret);
        return List.copyOf(threadList);
    }

    @Override
    public byte[] content(
            ConnectionTarget target, String secret, PullRequestRef ref, ContentKey key) {
        record(secret);
        contentCalls.incrementAndGet();
        return contents.getOrDefault(contentId(key), new byte[0]);
    }

    /** The map key {@link #content} reads: the object id when present, else commit and path. */
    public static String contentId(ContentKey key) {
        return key.objectId() != null ? key.objectId() : key.commitSha() + ":" + key.path();
    }

    @Override
    public CommentThread createThread(
            ConnectionTarget target, String secret, PullRequestRef ref, NewThread thread) {
        record(secret);
        Instant now = Instant.parse("2026-12-20T10:00:00Z");
        Comment first =
                new Comment(
                        "c" + ids.incrementAndGet(),
                        null,
                        new Identity("me", "Me", false),
                        thread.body(),
                        now,
                        now,
                        false);
        CommentThread created =
                new CommentThread(
                        "t" + ids.incrementAndGet(),
                        thread.anchor(),
                        thread.revisionId(),
                        ThreadStatus.OPEN,
                        true,
                        List.of(first),
                        now);
        threadList.add(created);
        return created;
    }

    @Override
    public Comment reply(
            ConnectionTarget target,
            String secret,
            PullRequestRef ref,
            String threadId,
            @Nullable String parentId,
            String body) {
        record(secret);
        Instant now = Instant.parse("2026-12-20T10:05:00Z");
        return new Comment(
                "c" + ids.incrementAndGet(),
                parentId,
                new Identity("me", "Me", false),
                body,
                now,
                now,
                false);
    }

    @Override
    public void setThreadStatus(
            ConnectionTarget target,
            String secret,
            PullRequestRef ref,
            String threadId,
            ThreadStatus status) {
        record(secret);
        statuses.put(threadId, status);
    }

    @Override
    public void setDecision(
            ConnectionTarget target,
            String secret,
            PullRequestRef ref,
            String reviewerId,
            ReviewDecision decision) {
        record(secret);
        decisions.put(reviewerId, decision);
    }

    private void record(String secret) {
        calls.incrementAndGet();
        lastSecret.set(secret);
        ProviderFailure injected = failure.get();
        if (injected != null) {
            throw injected;
        }
    }
}
