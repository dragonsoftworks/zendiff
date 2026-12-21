package com.dragonsoftworks.zendiff.shared.provider;

import java.time.Duration;
import java.util.List;
import java.util.Optional;

/** Lookup of a provider by kind; one home for what every caller of the providers shares. */
public final class PullRequestProviders {

    /** Wait advised to the user when a throttled provider names no time. */
    public static final Duration DEFAULT_RETRY_AFTER = Duration.ofSeconds(60);

    private PullRequestProviders() {}

    /** The provider registered for the kind, or empty when none is. */
    public static Optional<PullRequestProvider> find(
            List<PullRequestProvider> providers, ProviderKind kind) {
        return providers.stream().filter(p -> p.kind() == kind).findFirst();
    }
}
