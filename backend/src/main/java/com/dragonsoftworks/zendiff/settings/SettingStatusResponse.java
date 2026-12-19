package com.dragonsoftworks.zendiff.settings;

/** One setting or secret: whether the app needs it, whether it is set, and whether it works. */
public record SettingStatusResponse(String key, boolean required, boolean set, boolean works) {}
