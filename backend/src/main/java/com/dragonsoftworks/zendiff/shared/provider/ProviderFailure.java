package com.dragonsoftworks.zendiff.shared.provider;

import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;

import lombok.Getter;

import org.jspecify.annotations.Nullable;

import java.time.Duration;

/** Thrown by a provider call when the remote service rejects or fails the request. */
@Getter
public class ProviderFailure extends RuntimeException {

    private static final long serialVersionUID = 1L;

    private final Outcome outcome;
    @Nullable private final Duration retryAfter;

    public ProviderFailure(Outcome outcome, String detail) {
        this(outcome, detail, null, null);
    }

    public ProviderFailure(Outcome outcome, String detail, @Nullable Duration retryAfter) {
        this(outcome, detail, retryAfter, null);
    }

    public ProviderFailure(Outcome outcome, String detail, @Nullable Throwable cause) {
        this(outcome, detail, null, cause);
    }

    public ProviderFailure(
            Outcome outcome,
            String detail,
            @Nullable Duration retryAfter,
            @Nullable Throwable cause) {
        super(detail, cause);
        if (outcome == null || outcome == Outcome.OK) {
            throw new IllegalArgumentException("A failure needs a rejecting outcome");
        }
        this.outcome = outcome;
        this.retryAfter = retryAfter;
    }
}
