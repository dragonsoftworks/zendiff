package com.dragonsoftworks.zendiff.settings;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.after;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.verify;

import com.dragonsoftworks.zendiff.core.LaunchLines;
import com.dragonsoftworks.zendiff.core.WindowTheme;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.modulith.test.ApplicationModuleTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.support.TransactionTemplate;

/** Preferences against the real SQLite schema built by Flyway. */
@ApplicationModuleTest
class PreferencesModuleTest {

    @Autowired private PreferencesService preferences;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private ApplicationEventPublisher events;
    @Autowired private TransactionTemplate transactions;
    @MockitoBean private LaunchLines launchLines;

    @Test
    void defaultsToDarkThenKeepsOneRowWithTheLastWrite() {
        jdbc.update("DELETE FROM preferences");
        assertThat(preferences.get().theme()).isEqualTo(ThemeChoice.DARK);

        preferences.save(new PreferencesRequest(ThemeChoice.LIGHT));
        preferences.save(new PreferencesRequest(ThemeChoice.DARK));
        preferences.save(new PreferencesRequest(ThemeChoice.LIGHT));

        assertThat(preferences.get().theme()).isEqualTo(ThemeChoice.LIGHT);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM preferences", Integer.class))
                .isEqualTo(1);
    }

    @Test
    void saveAnnouncesTheThemeToTauriAfterTheCommit() {
        // Ensure a theme change even if an earlier test in the shared context saved LIGHT.
        preferences.save(new PreferencesRequest(ThemeChoice.DARK));
        verify(launchLines, timeout(5000)).theme(WindowTheme.DARK);
        clearInvocations(launchLines);

        preferences.save(new PreferencesRequest(ThemeChoice.LIGHT));
        verify(launchLines, timeout(5000)).theme(WindowTheme.LIGHT);
    }

    @Test
    void duplicateAndStaleThemeEventsAnnounceOnceWithLatestCommittedTheme() {
        preferences.save(new PreferencesRequest(ThemeChoice.DARK));
        verify(launchLines, timeout(5000)).theme(WindowTheme.DARK);
        clearInvocations(launchLines);

        preferences.save(new PreferencesRequest(ThemeChoice.LIGHT));
        verify(launchLines, timeout(5000)).theme(WindowTheme.LIGHT);

        transactions.executeWithoutResult(status -> {
            events.publishEvent(new ThemeChanged(ThemeChoice.LIGHT));
            events.publishEvent(new ThemeChanged(ThemeChoice.LIGHT));
            events.publishEvent(new ThemeChanged(ThemeChoice.DARK));
        });

        verify(launchLines, after(300).times(1)).theme(WindowTheme.LIGHT);
        verify(launchLines, never()).theme(WindowTheme.DARK);
    }
}
