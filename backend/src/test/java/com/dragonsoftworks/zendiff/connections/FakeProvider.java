package com.dragonsoftworks.zendiff.connections;

import com.dragonsoftworks.zendiff.shared.provider.Capabilities;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.CredentialKind;
import com.dragonsoftworks.zendiff.shared.provider.CurrentUser;
import com.dragonsoftworks.zendiff.shared.provider.Identity;
import com.dragonsoftworks.zendiff.shared.provider.MarkdownFlavor;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
import com.dragonsoftworks.zendiff.shared.provider.ProviderGuide;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProvider;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;
import com.dragonsoftworks.zendiff.shared.provider.ReviewDecision;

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

    static final Capabilities CAPABILITIES =
            new Capabilities(
                    true,
                    false,
                    false,
                    true,
                    List.of(ReviewDecision.APPROVE),
                    false,
                    false,
                    MarkdownFlavor.COMMONMARK,
                    List.of(CredentialKind.PERSONAL_ACCESS_TOKEN));

    static final ProviderGuide GUIDE =
            new ProviderGuide(
                    List.of("https://fake.example/org"),
                    ProviderGuide.SERVER_URL + "/tokens",
                    List.of("Code (Read)"));

    @Override
    public Capabilities capabilities() {
        return CAPABILITIES;
    }

    @Override
    public ProviderGuide guide() {
        return GUIDE;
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
    public CurrentUser currentUser(ConnectionTarget target, String secret) {
        calls.incrementAndGet();
        lastSecret.set(secret);
        Outcome current = outcome.get();
        if (current != Outcome.OK) {
            throw new ProviderFailure(current, "fake", retryAfter.get());
        }
        return new CurrentUser(new Identity(currentUserId.get(), "Fake User", false), List.of());
    }
}
