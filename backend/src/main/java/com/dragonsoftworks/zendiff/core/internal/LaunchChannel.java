package com.dragonsoftworks.zendiff.core.internal;

import static java.nio.charset.StandardCharsets.UTF_8;

import lombok.extern.slf4j.Slf4j;

import org.springframework.boot.SpringApplication;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.stereotype.Component;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.security.MessageDigest;
import java.util.Optional;

/**
 * The launch token and the stdin lifeline (desktop.md section 2 step 3): Tauri writes the token as
 * the first stdin line and keeps stdin open; end of file means Tauri is gone, so the app exits.
 */
@Slf4j
@Component
public class LaunchChannel {

    private final byte[] token;

    @SuppressWarnings("PMD.CloseResource") // stdin is the lifeline and stays open
    public LaunchChannel(AppProperties properties, ConfigurableApplicationContext context) {
        Optional<String> fromEnv =
                Optional.ofNullable(properties.launchToken()).filter(t -> !t.isBlank());
        if (fromEnv.isPresent()) {
            this.token = bytes(fromEnv.get());
            return;
        }
        BufferedReader stdin = openStdin();
        String line = readLine(stdin);
        if (line == null || line.isBlank()) {
            throw new IllegalStateException("No launch token: stdin closed before the first line");
        }
        this.token = bytes(line.strip());
        Thread.ofPlatform().daemon().name("launch-channel").start(() -> watch(stdin, context));
    }

    /** Constant-time comparison, so the token cannot be guessed byte by byte. */
    public boolean matches(String candidate) {
        return candidate != null && MessageDigest.isEqual(token, bytes(candidate));
    }

    private static void watch(BufferedReader stdin, ConfigurableApplicationContext context) {
        try {
            while (stdin.readLine() != null) {
                log.debug("Ignoring an extra stdin line");
            }
        } catch (IOException e) {
            log.warn("stdin failed; treating it as end of file", e);
        }
        log.info("stdin closed: the shell is gone, shutting down");
        int code = SpringApplication.exit(context);
        System.exit(code); // NOPMD: desktop.md section 2 step 3, no orphan JVM
    }

    /** Never closed: stdin is the lifeline and stays open while the app runs. */
    private static BufferedReader openStdin() {
        return new BufferedReader(new InputStreamReader(System.in, UTF_8));
    }

    private static String readLine(BufferedReader stdin) {
        try {
            return stdin.readLine();
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot read the launch token from stdin", e);
        }
    }

    private static byte[] bytes(String value) {
        return value.getBytes(UTF_8);
    }
}
