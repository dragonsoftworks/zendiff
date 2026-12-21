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

    /** Creates a failure with its outcome and a short, secret-free detail. */
    public ProviderFailure(Outcome outcome, String detail) {
        this(outcome, detail, null, null);
    }

    /** Creates a failure that tells the caller when to retry. */
    public ProviderFailure(Outcome outcome, String detail, @Nullable Duration retryAfter) {
        this(outcome, detail, retryAfter, null);
    }

    /** Creates a failure that keeps its cause. */
    public ProviderFailure(Outcome outcome, String detail, @Nullable Throwable cause) {
        this(outcome, detail, null, cause);
    }

    /** Creates a failure with all of its parts. */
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
