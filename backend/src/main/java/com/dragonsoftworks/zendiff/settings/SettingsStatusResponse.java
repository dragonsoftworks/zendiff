package com.dragonsoftworks.zendiff.settings;

import java.util.List;

/** {@code complete} is false while a required setting is missing; the first-run guard reads it. */
public record SettingsStatusResponse(boolean complete, List<SettingStatusResponse> settings) {}
