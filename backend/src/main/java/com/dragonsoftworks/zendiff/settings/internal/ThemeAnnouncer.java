package com.dragonsoftworks.zendiff.settings.internal;

import com.dragonsoftworks.zendiff.core.LaunchLines;
import com.dragonsoftworks.zendiff.core.WindowTheme;
import com.dragonsoftworks.zendiff.settings.PreferencesService;
import com.dragonsoftworks.zendiff.settings.ThemeChoice;

import lombok.RequiredArgsConstructor;

import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/** Tells Tauri the stored theme once the app is up (desktop.md section 2 step 4). */
@Component
@RequiredArgsConstructor
class ThemeAnnouncer {

    private final PreferencesService preferences;
    private final LaunchLines launchLines;

    @EventListener(ApplicationReadyEvent.class)
    void announce() {
        launchLines.theme(
                preferences.get().theme() == ThemeChoice.LIGHT
                        ? WindowTheme.LIGHT
                        : WindowTheme.DARK);
    }
}
