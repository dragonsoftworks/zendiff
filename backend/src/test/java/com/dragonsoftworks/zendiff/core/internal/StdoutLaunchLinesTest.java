package com.dragonsoftworks.zendiff.core.internal;

import static org.assertj.core.api.Assertions.assertThat;

import com.dragonsoftworks.zendiff.core.WindowTheme;

import org.junit.jupiter.api.Test;

import java.io.ByteArrayOutputStream;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;

class StdoutLaunchLinesTest {

    @Test
    @SuppressWarnings("PMD.CloseResource") // the original System.out must stay open
    void printsTheThemeLine() {
        PrintStream original = System.out;
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (PrintStream capture = new PrintStream(bytes, true, StandardCharsets.UTF_8)) {
            System.setOut(capture);
            StdoutLaunchLines lines = new StdoutLaunchLines();
            lines.theme(WindowTheme.DARK);
            lines.theme(WindowTheme.LIGHT);
        } finally {
            System.setOut(original);
        }

        assertThat(bytes.toString(StandardCharsets.UTF_8).lines())
                .containsExactly("APP_THEME dark", "APP_THEME light");
    }
}
