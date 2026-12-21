package com.dragonsoftworks.zendiff.settings.internal;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.dragonsoftworks.zendiff.core.LaunchLines;
import com.dragonsoftworks.zendiff.core.WindowTheme;
import com.dragonsoftworks.zendiff.settings.PreferencesResponse;
import com.dragonsoftworks.zendiff.settings.PreferencesService;
import com.dragonsoftworks.zendiff.settings.ThemeChanged;
import com.dragonsoftworks.zendiff.settings.ThemeChoice;

import org.junit.jupiter.api.Test;

class ThemeAnnouncerTest {

    private final PreferencesService preferences = mock(PreferencesService.class);
    private final LaunchLines lines = mock(LaunchLines.class);

    @Test
    void announcesTheStoredThemeOnReady() {
        when(preferences.get()).thenReturn(new PreferencesResponse(ThemeChoice.LIGHT));

        new ThemeAnnouncer(preferences, lines).announce();

        verify(lines).theme(WindowTheme.LIGHT);
    }

    @Test
    void announcesTheLatestCommittedThemeInsteadOfStaleEvent() {
        when(preferences.get()).thenReturn(new PreferencesResponse(ThemeChoice.DARK));

        ThemeAnnouncer announcer = new ThemeAnnouncer(preferences, lines);
        announcer.on(new ThemeChanged(ThemeChoice.LIGHT));
        announcer.on(new ThemeChanged(ThemeChoice.LIGHT));

        verify(lines, times(1)).theme(WindowTheme.DARK);
    }
}
