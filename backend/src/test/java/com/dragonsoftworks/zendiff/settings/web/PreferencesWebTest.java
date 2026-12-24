package com.dragonsoftworks.zendiff.settings.web;

import static com.dragonsoftworks.zendiff.RecordedExchange.record;
import static com.dragonsoftworks.zendiff.core.CoreWebSliceConfig.withToken;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.dragonsoftworks.zendiff.DswRecorded;
import com.dragonsoftworks.zendiff.core.CoreWebSliceConfig;
import com.dragonsoftworks.zendiff.settings.PreferencesRequest;
import com.dragonsoftworks.zendiff.settings.PreferencesResponse;
import com.dragonsoftworks.zendiff.settings.PreferencesService;
import com.dragonsoftworks.zendiff.settings.ThemeChoice;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

/**
 * HTTP-level behaviour of the preferences endpoints. The names below are the {@link DswRecorded}
 * recordings.
 */
@WebMvcTest(PreferencesController.class)
@Import(CoreWebSliceConfig.class)
class PreferencesWebTest {

    private static final String PATH = "/api/settings/preferences";

    @Autowired private MockMvcTester mvc;
    @MockitoBean private PreferencesService preferences;

    @Test
    void getReturnsTheStoredTheme() {
        when(preferences.get()).thenReturn(new PreferencesResponse(ThemeChoice.DARK));

        assertThat(withToken(mvc.get().uri(PATH)))
                .hasStatusOk()
                .bodyText()
                .isEqualTo("{\"theme\":\"DARK\"}");
    }

    @Test
    void putStoresAndReturnsTheTheme() {
        var request = new PreferencesRequest(ThemeChoice.LIGHT);
        when(preferences.save(request)).thenReturn(new PreferencesResponse(ThemeChoice.LIGHT));

        assertThat(
                        withToken(
                                mvc.put()
                                        .uri(PATH)
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"theme\":\"LIGHT\"}")))
                .hasStatusOk()
                .bodyText()
                .isEqualTo("{\"theme\":\"LIGHT\"}");
        verify(preferences).save(request);
    }

    @Test
    void recordsTheResponsesTheFrontendSpecsLoad() {
        when(preferences.get()).thenReturn(new PreferencesResponse(ThemeChoice.DARK));
        when(preferences.save(new PreferencesRequest(ThemeChoice.DARK)))
                .thenReturn(new PreferencesResponse(ThemeChoice.DARK));

        record("settingsGet", mvc.get().uri(PATH));
        record(
                "settingsPut",
                mvc.put()
                        .uri(PATH)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"theme\":\"DARK\"}"));
    }

    @Test
    void putWithoutOrWithUnknownThemeIs400() {
        assertThat(
                        withToken(
                                mvc.put()
                                        .uri(PATH)
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{}")))
                .hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(
                        withToken(
                                mvc.put()
                                        .uri(PATH)
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"theme\":\"PINK\"}")))
                .hasStatus(HttpStatus.BAD_REQUEST);
        verifyNoInteractions(preferences);
    }

    @Test
    void withoutTheLaunchTokenIs401() {
        assertThat(mvc.get().uri(PATH)).hasStatus(HttpStatus.UNAUTHORIZED);
    }
}
