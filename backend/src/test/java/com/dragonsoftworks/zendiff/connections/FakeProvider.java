package com.dragonsoftworks.zendiff.connections;

import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProvider;

import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

/** Test provider: answers the outcome set on it and remembers the last secret it was given. */
class FakeProvider implements PullRequestProvider {

    final AtomicReference<Outcome> outcome = new AtomicReference<>(Outcome.OK);
    final AtomicReference<String> lastSecret = new AtomicReference<>();
    final AtomicInteger calls = new AtomicInteger();

    @Override
    public String kind() {
        return "fake";
    }

    @Override
    public String displayName() {
        return "Fake";
    }

    @Override
    public ConnectionCheck check(ConnectionTarget target, String secret) {
        calls.incrementAndGet();
        lastSecret.set(secret);
        return new ConnectionCheck(outcome.get(), "fake");
    }
}
