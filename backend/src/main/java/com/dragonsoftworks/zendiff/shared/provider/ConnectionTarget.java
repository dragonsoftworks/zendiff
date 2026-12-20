package com.dragonsoftworks.zendiff.shared.provider;

/** Where a connection points: the server (collection) URL and the project on it. */
public record ConnectionTarget(String serverUrl, String project) {}
