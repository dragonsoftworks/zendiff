package com.dragonsoftworks.zendiff.connections;

import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.CredentialKind;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProvider;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;

import java.time.Duration;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

/** Test provider: answers the outcome set on it and remembers the last secret it was given. */
class FakeProvider implements PullRequestProvider {

    final AtomicReference<Outcome> outcome = new AtomicReference<>(Outcome.OK);
    final AtomicReference<Duration> retryAfter = new AtomicReference<>();
    final AtomicReference<String> lastSecret = new AtomicReference<>();
    final AtomicInteger calls = new AtomicInteger();
    final AtomicReference<List<PullRequestSummary>> pullRequests = new AtomicReference<>(List.of());
    final AtomicReference<String> currentUserId = new AtomicReference<>("fake-user");

    @Override
    public ProviderKind kind() {
        return ProviderKind.AZURE_DEVOPS;
    }

    @Override
    public List<CredentialKind> credentialKinds() {
        return List.of(CredentialKind.PERSONAL_ACCESS_TOKEN);
    }

    @Override
    public String displayName() {
        return "Fake";
    }

    @Override
    public ConnectionCheck check(ConnectionTarget target, String secret) {
        calls.incrementAndGet();
        lastSecret.set(secret);
        return new ConnectionCheck(outcome.get(), "fake", retryAfter.get());
    }

    @Override
    public List<PullRequestSummary> openPullRequests(ConnectionTarget target, String secret) {
        calls.incrementAndGet();
        lastSecret.set(secret);
        Outcome current = outcome.get();
        if (current != Outcome.OK) {
            throw new ProviderFailure(current, "fake", retryAfter.get());
        }
        return pullRequests.get();
    }

    @Override
    public String currentUserId(ConnectionTarget target, String secret) {
        calls.incrementAndGet();
        lastSecret.set(secret);
        Outcome current = outcome.get();
        if (current != Outcome.OK) {
            throw new ProviderFailure(current, "fake", retryAfter.get());
        }
        return currentUserId.get();
    }
}
