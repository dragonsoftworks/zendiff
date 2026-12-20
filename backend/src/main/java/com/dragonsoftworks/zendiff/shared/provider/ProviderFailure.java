package com.dragonsoftworks.zendiff.shared.provider;

import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;

import lombok.Getter;

/** Thrown by a provider call when the remote service rejects or fails the request. */
@Getter
public class ProviderFailure extends RuntimeException {

    private static final long serialVersionUID = 1L;

    private final Outcome outcome;

    public ProviderFailure(Outcome outcome, String detail) {
        super(detail);
        this.outcome = outcome;
    }

    public ProviderFailure(Outcome outcome, String detail, Throwable cause) {
        super(detail, cause);
        this.outcome = outcome;
    }
}
