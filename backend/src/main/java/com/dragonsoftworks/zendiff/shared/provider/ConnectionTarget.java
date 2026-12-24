package com.dragonsoftworks.zendiff.shared.provider;

import org.jspecify.annotations.Nullable;

import java.net.URI;
import java.util.Objects;

/**
 * Where a connection points: the server (collection) URL and the project on it. Both are trimmed
 * and the URL loses trailing slashes, so every caller sees one form.
 */
public record ConnectionTarget(@Nullable String serverUrl, @Nullable String project) {

    public ConnectionTarget {
        serverUrl = stripTrailingSlashes(serverUrl);
        if (project != null) {
            project = project.trim();
        }
    }

    /**
     * {@code {org} / {project}}, or only {@code {org}} without a project: the org is the last path
     * segment of the URL, else its host.
     */
    public String defaultName() {
        return project == null || project.isEmpty()
                ? organization()
                : organization() + " / " + project;
    }

    private String organization() {
        if (serverUrl == null) {
            return "";
        }
        try {
            URI uri = ConnectionUriGuard.parse(serverUrl);
            String path = Objects.requireNonNullElse(uri.getPath(), "");
            if (!path.isEmpty()) {
                return path.substring(path.lastIndexOf('/') + 1);
            }
            return uri.getHost() == null ? serverUrl : uri.getHost();
            // A server URL that is not a URI has no organization segment; the raw value is the
            // label.
        } catch (IllegalArgumentException ignored) {
            return serverUrl;
        }
    }

    private static @Nullable String stripTrailingSlashes(@Nullable String value) {
        if (value == null) {
            return null;
        }
        String text = value.trim();
        int end = text.length();
        while (end > 0 && text.charAt(end - 1) == '/') {
            end--;
        }
        return text.substring(0, end);
    }
}
