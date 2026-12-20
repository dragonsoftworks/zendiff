package com.dragonsoftworks.zendiff.core.internal;

import static java.nio.charset.StandardCharsets.UTF_8;

import lombok.extern.slf4j.Slf4j;

import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.SpringApplication;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.stereotype.Component;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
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
class LaunchChannel {

    private final byte[] token;

    @Autowired
    LaunchChannel(AppProperties properties, ConfigurableApplicationContext context) {
        this(properties, System.in, () -> shutDown(context));
    }

    /** For tests: the stream and the end-of-input action are injected. */
    @SuppressWarnings("PMD.CloseResource") // stdin is the lifeline and stays open
    LaunchChannel(AppProperties properties, InputStream in, Runnable onEndOfInput) {
        Optional<String> fromEnv =
                Optional.ofNullable(properties.launchToken()).filter(t -> !t.isBlank());
        if (fromEnv.isPresent()) {
            this.token = bytes(fromEnv.get());
            return;
        }
        BufferedReader stdin = new BufferedReader(new InputStreamReader(in, UTF_8));
        String line = readLine(stdin);
        if (line == null || line.isBlank()) {
            throw new IllegalStateException("No launch token: stdin closed before the first line");
        }
        this.token = bytes(line.strip());
        Thread.ofPlatform().daemon().name("launch-channel").start(() -> watch(stdin, onEndOfInput));
    }

    /** Constant-time comparison, so the token cannot be guessed byte by byte. */
    boolean matches(@Nullable String candidate) {
        return candidate != null && MessageDigest.isEqual(token, bytes(candidate));
    }

    private static void watch(BufferedReader stdin, Runnable onEndOfInput) {
        try {
            while (stdin.readLine() != null) {
                log.debug("Ignoring an extra stdin line");
            }
        } catch (IOException e) {
            log.warn("stdin failed; treating it as end of file", e);
        }
        log.info("stdin closed: the shell is gone, shutting down");
        onEndOfInput.run();
    }

    private static void shutDown(ConfigurableApplicationContext context) {
        int code = SpringApplication.exit(context);
        System.exit(code); // NOPMD: desktop.md section 2 step 3, no orphan JVM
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
