package com.dragonsoftworks.zendiff.shared.provider;

import java.util.List;

/**
 * Provider-specific help for the connection form, so the UI names no provider term: example server
 * URLs, the token page (a template whose {@code {serverUrl}} is the connection's server URL) and
 * the display names of the scopes a credential needs.
 */
public record ProviderGuide(
        List<String> serverUrlExamples, String tokenPageUrlTemplate, List<String> requiredScopes) {

    /** Placeholder in {@link #tokenPageUrlTemplate()} for the server URL. */
    public static final String SERVER_URL = "{serverUrl}";

    public ProviderGuide {
        serverUrlExamples = List.copyOf(serverUrlExamples);
        requiredScopes = List.copyOf(requiredScopes);
    }

    /** The token page for the target's server; the target already drops trailing slashes. */
    public String tokenPageUrl(ConnectionTarget target) {
        String serverUrl = target.serverUrl() == null ? "" : target.serverUrl();
        return tokenPageUrlTemplate.replace(SERVER_URL, serverUrl);
    }
}
