package com.dragonsoftworks.zendiff.settings;

import jakarta.validation.constraints.NotNull;

/** The preferences to store; the last write wins. */
public record PreferencesRequest(@NotNull ThemeChoice theme) {}
