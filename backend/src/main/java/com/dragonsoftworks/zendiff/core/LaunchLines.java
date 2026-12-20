package com.dragonsoftworks.zendiff.core;

/** Lines the backend prints for Tauri after startup (desktop.md section 2 step 4). */
public interface LaunchLines {

    /** Prints {@code APP_THEME dark|light}; Tauri sets the native title bar theme from it. */
    void theme(WindowTheme theme);
}
