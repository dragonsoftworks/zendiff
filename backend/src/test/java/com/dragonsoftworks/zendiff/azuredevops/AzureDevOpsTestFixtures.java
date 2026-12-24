package com.dragonsoftworks.zendiff.azuredevops;

import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsFixtureClient;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.CurrentUser;
import com.dragonsoftworks.zendiff.shared.provider.ProjectSummary;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProvider;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;

import java.time.Duration;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;

/**
 * The Azure DevOps fixture client exposed to other modules' tests, backed by the in-memory JSON
 * fixtures.
 */
public final class AzureDevOpsTestFixtures {

    private final AzureDevOpsFixtureClient delegate = new AzureDevOpsFixtureClient();

    /** The outcome injected into the next fixture call. */
    public final AtomicReference<Outcome> outcome = delegate.outcome;

    /** The retry delay injected into a throttled fixture call. */
    public final AtomicReference<Duration> retryAfter = delegate.retryAfter;

    /** The production provider wired to this fixture client. */
    public PullRequestProvider provider() {
        return delegate.provider();
    }

    /** Checks the credential against the fixture responses. */
    public ConnectionCheck check(ConnectionTarget target, String secret) {
        return delegate.check(target, secret);
    }

    /** Lists the fixture projects. */
    public List<ProjectSummary> projects(ConnectionTarget target, String secret) {
        return delegate.projects(target, secret);
    }

    /** Lists the fixture open pull requests. */
    public List<PullRequestSummary> openPullRequests(ConnectionTarget target, String secret) {
        return delegate.openPullRequests(target, secret);
    }

    /** Returns the fixture authenticated user. */
    public CurrentUser currentUser(ConnectionTarget target, String secret) {
        return delegate.currentUser(target, secret);
    }
}
