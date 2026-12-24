package com.dragonsoftworks.zendiff.core.internal;

import com.dragonsoftworks.zendiff.core.LaunchLines;
import com.dragonsoftworks.zendiff.core.WindowTheme;

import org.springframework.stereotype.Component;

import java.util.Locale;

/** Prints {@code APP_THEME} lines to stdout, read by Tauri (docs/shell.md). */
@Component
class StdoutLaunchLines implements LaunchLines {

    @Override
    public void theme(WindowTheme theme) {
        String name = theme.name().toLowerCase(Locale.ROOT);
        System.out.println("APP_THEME " + name); // NOPMD: launch protocol line read by Tauri
    }
}
