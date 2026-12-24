// Copied from dsw-guidelines presets/spring @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
package com.dragonsoftworks.zendiff;

import com.networknt.schema.SchemaRegistry;
import com.networknt.schema.dialect.Dialects;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Recorded API responses (blueprints/spring/testing.md; angular/rules.md
 * `security-headers-are-complete`). A web test passes the body the real controller sent; the
 * frontend specs load it from {@code frontend/src/testing/recorded/<operationId>[.<case>].json}. A
 * run fails when the committed file is missing or differs from the body; {@code ./mvnw test
 * -Ddsw.record=true} writes it instead. Every run also validates the body against the operation's
 * response schema in {@code backend/openapi.json} (system property {@code dsw.spec}), with no field
 * the schema does not name.
 */
public final class DswRecorded {

    private static final Pattern NAME = Pattern.compile("[a-z][A-Za-z0-9]*(\\.[a-z0-9-]+)?");
    private static final JsonMapper JSON = JsonMapper.builder().build();

    private DswRecorded() {}

    /**
     * Validates the body against the contract, then compares it with the recording {@code name}, or
     * writes it under -Ddsw.record=true.
     */
    public static void record(String name, int status, String body) {
        if (!NAME.matcher(name).matches()) {
            throw new IllegalArgumentException(
                    "recording name " + name + " is not <operationId>[.<case>]");
        }
        Path file = dir().resolve(name + ".json");
        JsonNode actual = JSON.readTree(body);
        validate(name.split("\\.")[0], status, actual);
        if (Boolean.getBoolean("dsw.record")) {
            write(file, JSON.writerWithDefaultPrettyPrinter().writeValueAsString(actual) + "\n");
            return;
        }
        if (!Files.isRegularFile(file)) {
            throw new AssertionError(
                    "[recordings-are-named-and-complete] "
                            + file
                            + " is missing. Instead: "
                            + rerun());
        }
        if (!JSON.readTree(read(file)).equals(actual)) {
            throw new AssertionError(
                    "[recordings-are-named-and-complete] "
                            + file
                            + " is stale, the API sends another body. Instead: "
                            + rerun());
        }
    }

    private static void validate(String operationId, int status, JsonNode body) {
        Path spec = Path.of(System.getProperty("dsw.spec", "openapi.json"));
        if (!Files.isRegularFile(spec)) {
            throw mismatch(spec + " is missing");
        }
        JsonNode doc = JSON.readTree(read(spec));
        JsonNode responses = responses(doc, operationId);
        JsonNode response = responses.path(String.valueOf(status));
        if (response.isMissingNode() && status >= 400) {
            response = responses.path("default");
        }
        JsonNode content = response.path("content");
        if (content.isEmpty()) {
            throw mismatch(operationId + " declares no body for status " + status);
        }
        // Refs point into components, so the response schema carries them along.
        JsonNode declared = content.iterator().next().path("schema").deepCopy();
        JsonNode shared = doc.path("components").deepCopy();
        if (!(declared instanceof ObjectNode schema)
                || !(shared instanceof ObjectNode components)) {
            throw mismatch(operationId + " declares no schema for status " + status);
        }
        close(schema);
        components.path("schemas").forEach(DswRecorded::close);
        schema.set("components", components);
        List<?> errors =
                SchemaRegistry.withDialect(Dialects.getOpenApi30())
                        .getSchema(schema)
                        .validate(body);
        if (!errors.isEmpty()) {
            throw mismatch(
                    "the " + status + " body of " + operationId + " breaks its schema: " + errors);
        }
    }

    private static JsonNode responses(JsonNode doc, String operationId) {
        for (JsonNode path : doc.path("paths")) {
            for (JsonNode operation : path) {
                if (operationId.equals(operation.path("operationId").asString(""))) {
                    return operation.path("responses");
                }
            }
        }
        throw mismatch("the spec has no operation " + operationId);
    }

    /** A field the schema does not name is as much a lie as a missing one. */
    private static void close(JsonNode node) {
        if (!(node instanceof ObjectNode schema)) {
            return;
        }
        if (schema.has("properties")) {
            if (!schema.has("additionalProperties")) {
                schema.put("additionalProperties", false);
            }
            schema.path("properties").forEach(DswRecorded::close);
        }
        close(schema.path("items"));
        close(schema.path("additionalProperties"));
    }

    private static AssertionError mismatch(String what) {
        return new AssertionError(
                "[recordings-match-the-contract] "
                        + what
                        + ". Instead: fix the controller or advice, then run ./mvnw test"
                        + " -Dtest=OpenApiSpecTest and commit openapi.json");
    }

    private static String rerun() {
        return "run ./mvnw test -Ddsw.record=true and commit the file"
                + " (blueprints/spring/testing.md)";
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
