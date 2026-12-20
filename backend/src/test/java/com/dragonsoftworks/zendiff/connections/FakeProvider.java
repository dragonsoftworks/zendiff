package com.dragonsoftworks.zendiff.connections;

import com.dragonsoftworks.zendiff.azuredevops.AzureDevOpsService;
import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsFixtureClient;
import com.dragonsoftworks.zendiff.shared.provider.Capabilities;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.CurrentUser;
import com.dragonsoftworks.zendiff.shared.provider.ProviderGuide;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProvider;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;

import java.time.Duration;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Test provider backed by the Azure DevOps JSON fixtures mapped through the production Azure DevOps
 * probe, readers and mapping code. Supports injecting failures via {@link #outcome} and {@link
 * #retryAfter}.
 */
class FakeProvider implements PullRequestProvider {

    private final AzureDevOpsFixtureClient fixtures = new AzureDevOpsFixtureClient();
    private final AzureDevOpsService azureDevOps = new AzureDevOpsService(fixtures.client);

    final AtomicReference<Outcome> outcome = fixtures.outcome;
    final AtomicReference<Duration> retryAfter = fixtures.retryAfter;
    final AtomicReference<String> lastSecret = new AtomicReference<>();
    final AtomicInteger calls = new AtomicInteger();

    @Override
    public ProviderKind kind() {
        return azureDevOps.kind();
    }

    @Override
    public Capabilities capabilities() {
        return azureDevOps.capabilities();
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
}
