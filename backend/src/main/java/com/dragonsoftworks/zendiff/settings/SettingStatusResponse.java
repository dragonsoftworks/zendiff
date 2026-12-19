package com.dragonsoftworks.zendiff.settings;

import org.jspecify.annotations.Nullable;

/**
 * One setting or secret: whether the app needs it, whether it is set, and whether it works (null
 * until a real check exists).
 */
public record SettingStatusResponse(
        String key, boolean required, boolean set, @Nullable Boolean works) {}
