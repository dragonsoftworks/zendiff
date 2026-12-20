package com.dragonsoftworks.zendiff.shared.provider;

import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;

import org.jspecify.annotations.Nullable;

import java.time.Duration;
import java.util.List;
import java.util.Optional;

/**
 * The one mapping from a provider {@link Outcome} to a module's own exception: each module names
 * its exceptions, this decides which one an outcome becomes.
 */
public interface ProviderRejections<E extends RuntimeException> {

    E unauthorized();

    E missingScope(List<String> requiredScopes, @Nullable String tokenPageUrl);

    E projectNotFound();

    E notFound();

    E throttled(Duration retryAfter);

    E unreachable(@Nullable Throwable cause);

    /**
     * The exception for {@code outcome}, empty for {@link Outcome#OK}; a missing {@code retryAfter}
     * becomes {@link PullRequestProviders#DEFAULT_RETRY_AFTER}.
     */
    default Optional<E> of(
            Outcome outcome,
            @Nullable Duration retryAfter,
            @Nullable Throwable cause,
            PullRequestProvider provider,
            ConnectionTarget target) {
        return switch (outcome) {
            case OK -> Optional.empty();
            case UNAUTHORIZED -> Optional.of(unauthorized());
            case MISSING_SCOPE ->
                    Optional.of(
                            missingScope(
                                    provider.guide().requiredScopes(),
                                    provider.guide().tokenPageUrl(target)));
            case PROJECT_NOT_FOUND -> Optional.of(projectNotFound());
            case NOT_FOUND -> Optional.of(notFound());
            case THROTTLED ->
                    Optional.of(
                            throttled(
                                    retryAfter != null
                                            ? retryAfter
                                            : PullRequestProviders.DEFAULT_RETRY_AFTER));
            case UNREACHABLE -> Optional.of(unreachable(cause));
        };
    }
}
