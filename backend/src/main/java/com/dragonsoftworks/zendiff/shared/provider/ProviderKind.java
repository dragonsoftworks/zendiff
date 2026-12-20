package com.dragonsoftworks.zendiff.shared.provider;

import com.fasterxml.jackson.annotation.JsonValue;

/** The pull request providers the app ships; {@link #id()} is the value on the wire. */
public enum ProviderKind {
    AZURE_DEVOPS("azure-devops");

    private final String id;

    ProviderKind(String id) {
        this.id = id;
    }

    /** Stable id used in the API, for example {@code azure-devops}. */
    @JsonValue
    public String id() {
        return id;
    }
}
