package com.dragonsoftworks.zendiff.settings.internal;

import com.dragonsoftworks.zendiff.core.LaunchLines;
import com.dragonsoftworks.zendiff.core.WindowTheme;
import com.dragonsoftworks.zendiff.settings.PreferencesService;
import com.dragonsoftworks.zendiff.settings.ThemeChanged;
import com.dragonsoftworks.zendiff.settings.ThemeChoice;

import lombok.RequiredArgsConstructor;

import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.modulith.events.ApplicationModuleListener;
import org.springframework.stereotype.Component;

/**
 * Tells Tauri the theme: the stored one once the app is up (desktop.md section 2 step 4), and a
 * saved one after its transaction commits.
 */
@Component
@RequiredArgsConstructor
class ThemeAnnouncer {

    private final PreferencesService preferences;
    private final LaunchLines launchLines;
    private WindowTheme lastAnnounced;

    @EventListener(ApplicationReadyEvent.class)
    void announce() {
        announce(preferences.get().theme());
    }

    @ApplicationModuleListener
    void on(ThemeChanged event) {
        // Read the latest committed theme, so a republished stale event cannot revert it.
        announce(preferences.get().theme());
    }

    private synchronized void announce(ThemeChoice theme) {
        WindowTheme next = theme == ThemeChoice.LIGHT ? WindowTheme.LIGHT : WindowTheme.DARK;
        if (next == lastAnnounced) {
            return;
        }
        launchLines.theme(next);
        lastAnnounced = next;
    }
}
