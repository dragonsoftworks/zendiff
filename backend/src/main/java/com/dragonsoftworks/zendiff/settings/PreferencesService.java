package com.dragonsoftworks.zendiff.settings;

import com.dragonsoftworks.zendiff.core.LaunchLines;
import com.dragonsoftworks.zendiff.core.WindowTheme;
import com.dragonsoftworks.zendiff.settings.internal.PreferencesMapper;
import com.dragonsoftworks.zendiff.settings.internal.PreferencesRow;
import com.dragonsoftworks.zendiff.settings.internal.PreferencesRowRepository;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** The user's preferences: one row, created on first write; defaults until then. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class PreferencesService {

    private final PreferencesRowRepository rows;
    private final PreferencesMapper mapper;
    private final LaunchLines launchLines;

    public PreferencesResponse get() {
        return rows.findFirstBy()
                .map(mapper::toResponse)
                .orElseGet(() -> new PreferencesResponse(ThemeChoice.DARK));
    }

    @Transactional
    public PreferencesResponse save(PreferencesRequest request) {
        PreferencesRow row = rows.findFirstBy().orElseGet(PreferencesRow::new);
        row.update(request.theme());
        PreferencesResponse saved = mapper.toResponse(rows.save(row));
        announce(saved);
        return saved;
    }

    private void announce(PreferencesResponse preferences) {
        launchLines.theme(
                preferences.theme() == ThemeChoice.LIGHT ? WindowTheme.LIGHT : WindowTheme.DARK);
    }
}
