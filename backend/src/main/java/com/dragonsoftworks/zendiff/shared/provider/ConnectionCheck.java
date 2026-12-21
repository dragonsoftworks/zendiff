package com.dragonsoftworks.zendiff.shared.provider;

import org.jspecify.annotations.Nullable;

import java.time.Duration;

/** Result of testing a secret against a provider; {@code detail} is for logs, not for users. */
public record ConnectionCheck(Outcome outcome, String detail, @Nullable Duration retryAfter) {

    /** What the provider answered. */
    public enum Outcome {
        OK,
        UNAUTHORIZED,
        MISSING_SCOPE,
        PROJECT_NOT_FOUND,
        /** A pull request, thread or file the provider no longer has. */
        NOT_FOUND,
        THROTTLED,
        UNREACHABLE
    }

    /** Creates a check result with its outcome and a short, secret-free detail. */
    public ConnectionCheck(Outcome outcome, String detail) {
        this(outcome, detail, null);
    }

    /** The result of a check that passed. */
    public static ConnectionCheck ok() {
        return new ConnectionCheck(Outcome.OK, "");
    }
}
