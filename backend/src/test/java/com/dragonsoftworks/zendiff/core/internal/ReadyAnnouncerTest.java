package com.dragonsoftworks.zendiff.core.internal;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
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
    void printsPortZeroWhenNoServerPortIsKnown() {
        assertThat(announceWith(new MockEnvironment()))
                .isEqualTo("APP_READY port=0" + System.lineSeparator());
    }

    private static String announceWith(MockEnvironment environment) {
        PrintStream stdout = System.out; // NOPMD: shared stdout, restored below
        ByteArrayOutputStream captured = new ByteArrayOutputStream();
        try (PrintStream replacement = new PrintStream(captured, true, StandardCharsets.UTF_8)) {
            System.setOut(replacement);
            new ReadyAnnouncer(environment).announce();
        } finally {
            System.setOut(stdout);
        }
        return captured.toString(StandardCharsets.UTF_8);
    }
}
