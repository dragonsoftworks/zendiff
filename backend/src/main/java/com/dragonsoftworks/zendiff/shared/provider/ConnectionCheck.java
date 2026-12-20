package com.dragonsoftworks.zendiff.shared.provider;

/** Result of testing a secret against a provider; {@code detail} is for logs, not for users. */
public record ConnectionCheck(Outcome outcome, String detail) {

    /** What the provider answered. */
    public enum Outcome {
        OK,
        UNAUTHORIZED,
        MISSING_SCOPE,
        PROJECT_NOT_FOUND,
        UNREACHABLE
    }

    public static ConnectionCheck ok() {
        return new ConnectionCheck(Outcome.OK, "");
    }
}
