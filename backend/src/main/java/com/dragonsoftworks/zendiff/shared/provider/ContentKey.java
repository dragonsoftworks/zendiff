package com.dragonsoftworks.zendiff.shared.provider;

import org.jspecify.annotations.Nullable;

/** Which file content to fetch: by object id when known, else by path at the commit. */
public record ContentKey(String path, @Nullable String objectId, String commitSha) {}
