package com.dragonsoftworks.zendiff.shared.provider;

/** A person or a group known to the provider: author, reviewer or the current user. */
public record Identity(String id, String displayName, boolean isGroup) {}
