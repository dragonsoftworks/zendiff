package com.dragonsoftworks.zendiff.core.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import org.junit.jupiter.api.Test;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.boot.web.server.servlet.context.ServletWebServerApplicationContext;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.mock.env.MockEnvironment;

import java.io.ByteArrayOutputStream;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;

/** The stdout line Tauri parses (desktop.md section 2 step 4). */
class ReadyAnnouncerTest {

    @Test
    void printsTheLineWithTheBoundPort() {
        String out = announceWith(new MockEnvironment().withProperty("local.server.port", "51234"));
        assertThat(out).isEqualTo("APP_READY port=51234" + System.lineSeparator());
    }

    @Test
    void failsWhenNoServerPortIsKnown() {
        assertThatThrownBy(() -> announceWith(new MockEnvironment()))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void staysSilentWithoutAWebServer() {
        ApplicationReadyEvent event = mock(ApplicationReadyEvent.class);
        when(event.getApplicationContext()).thenReturn(mock(ConfigurableApplicationContext.class));
        assertThat(announceWith(new MockEnvironment(), event)).isEmpty();
    }

    private static String announceWith(MockEnvironment environment) {
        ServletWebServerApplicationContext context = mock(ServletWebServerApplicationContext.class);
        ApplicationReadyEvent event = mock(ApplicationReadyEvent.class);
        when(event.getApplicationContext()).thenReturn(context);
        return announceWith(environment, event);
    }

    private static String announceWith(MockEnvironment environment, ApplicationReadyEvent event) {
        PrintStream stdout = System.out; // NOPMD: shared stdout, restored below
        ByteArrayOutputStream captured = new ByteArrayOutputStream();
        try (PrintStream replacement = new PrintStream(captured, true, StandardCharsets.UTF_8)) {
            System.setOut(replacement);
            new ReadyAnnouncer(environment).announce(event);
        } finally {
            System.setOut(stdout);
        }
        return captured.toString(StandardCharsets.UTF_8);
    }
}
