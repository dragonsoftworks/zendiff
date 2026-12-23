// Copied from dsw-guidelines presets/spring @ v1.0.0-818-gf240c2a; do not edit, rerun bin/preset.
package com.dragonsoftworks.zendiff;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.regex.Pattern;

/**
 * Recorded API responses (spring/testing.md, Recorded responses; angular/rules.md rule 56). A web
 * test passes the body the real controller sent; the frontend specs load it from {@code
 * frontend/src/testing/recorded/<operationId>[.<case>].json}. A run fails when the committed file
 * is missing or differs from the body; {@code ./mvnw test -Ddsw.record=true} writes it instead.
 */
public final class DswRecorded {

    private static final Pattern NAME = Pattern.compile("[a-z][A-Za-z0-9]*(\\.[a-z0-9-]+)?");
    private static final JsonMapper JSON = JsonMapper.builder().build();

    private DswRecorded() {}

    /** Compares the body with the recording {@code name}, or writes it under -Ddsw.record=true. */
    public static void record(String name, String body) {
        if (!NAME.matcher(name).matches()) {
            throw new IllegalArgumentException(
                    "recording name " + name + " is not <operationId>[.<case>]");
        }
        Path file = dir().resolve(name + ".json");
        JsonNode actual = JSON.readTree(body);
        if (Boolean.getBoolean("dsw.record")) {
            write(file, JSON.writerWithDefaultPrettyPrinter().writeValueAsString(actual) + "\n");
            return;
        }
        if (!Files.isRegularFile(file)) {
            throw new AssertionError(file + " is missing: " + rerun());
        }
        if (!JSON.readTree(read(file)).equals(actual)) {
            throw new AssertionError(file + " is stale, the API sends another body: " + rerun());
        }
    }

    private static String rerun() {
        return "run ./mvnw test -Ddsw.record=true and commit the file (spring/testing.md)";
    }

    /** frontend/src/testing/recorded/ beside the backend the tests run in. */
    private static Path dir() {
        for (Path p = Path.of("").toAbsolutePath(); p != null; p = p.getParent()) {
            Path frontend = p.resolve("frontend");
            if (Files.isDirectory(frontend)) {
                return frontend.resolve("src").resolve("testing").resolve("recorded");
            }
        }
        throw new IllegalStateException(
                "no frontend/ directory above " + Path.of("").toAbsolutePath());
    }

    private static String read(Path file) {
        try {
            return Files.readString(file, StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static void write(Path file, String json) {
        try {
            Files.createDirectories(file.getParent());
            Files.writeString(file, json, StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
