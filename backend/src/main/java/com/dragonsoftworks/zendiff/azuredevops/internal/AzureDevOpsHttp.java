package com.dragonsoftworks.zendiff.azuredevops.internal;

import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTransport.StatusFailure;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import org.jspecify.annotations.Nullable;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.client.RestClientException;
import org.springframework.web.util.DefaultUriBuilderFactory;
import org.springframework.web.util.UriBuilderFactory;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.Arrays;
import java.util.Locale;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Function;

/**
 * Low-level HTTP transport and response classification for Azure DevOps REST calls. Never logs
 * credentials or response bodies.
 */
@Slf4j
@RequiredArgsConstructor
class AzureDevOpsHttp {

    static final int MAX_BODY_BYTES = 256 * 1024;
    static final int MAX_LIST_BODY_BYTES = 4 * 1024 * 1024;

    private static final int HTML_SNIFF_CHARS = 64;
    private static final long MAX_RETRY_SECONDS = Duration.ofHours(1).toSeconds();

    private final AzureDevOpsApi api;
    private final Clock clock;

    static ValidatedTarget requireValid(ConnectionTarget target, String secret) {
        ValidationResult validation = validate(target, secret);
        if (validation.rejection() != null) {
            throw toFailure(validation.rejection());
        }
        return validation.target();
    }

    static ValidatedTarget requireValidServer(ConnectionTarget target, String secret) {
        ValidationResult validation = AzureDevOpsUriGuard.validateServer(target, secret);
        if (validation.rejection() != null) {
            throw toFailure(validation.rejection());
        }
        return validation.target();
    }

    static ValidationResult validate(ConnectionTarget target, String secret) {
        return AzureDevOpsUriGuard.validate(target, secret);
    }

    static boolean isSafeSegment(String value) {
        return AzureDevOpsUriGuard.isSafeSegment(value);
    }

    /** A repository id goes into the request path: anything unsafe is a failed read. */
    static void requireSafeRepositoryId(String repositoryId) {
        if (!isSafeSegment(repositoryId)) {
            throw new ProviderFailure(Outcome.UNREACHABLE, "invalid repository id");
        }
    }

    ProbeResult execute(
            ValidatedTarget target,
            String step,
            Outcome notFound,
            Function<AzureDevOpsApi, ResponseEntity<byte[]>> call) {
        try {
            RawResponse response = fetch(call);
            Optional<ConnectionCheck> failure = classify(response, step, notFound, clock);
            failure.ifPresent(check ->
                    log.debug(
                            "Azure DevOps call failed at {} on {}: {} ({})",
                            step,
                            target.host(),
                            check.outcome(),
                            check.detail()));
            return failure.map(check -> new ProbeResult(null, 0, check))
                    .orElseGet(() -> new ProbeResult(response.body(), response.byteLength(), null));
        } catch (RestClientException | IllegalArgumentException e) {
            log.debug(
                    "Azure DevOps transport error at {} on {}: {}",
                    step,
                    target.host(),
                    e.getClass().getSimpleName());
            return new ProbeResult(
                    null,
                    0,
                    new ConnectionCheck(
                            Outcome.UNREACHABLE,
                            step + " failed: " + e.getClass().getSimpleName()));
        }
    }

    /** Runs a JSON call and returns its body; a rejection becomes a {@link ProviderFailure}. */
    String text(
            ValidatedTarget target,
            String step,
            Function<AzureDevOpsApi, ResponseEntity<byte[]>> call) {
        ProbeResult result = execute(target, step, Outcome.NOT_FOUND, call);
        if (result.rejection() != null) {
            throw toFailure(result.rejection());
        }
        return result.body();
    }

    /**
     * Runs a call for raw bytes (file content); the body is never decoded as text, only its start
     * is sniffed for a sign-in page.
     */
    byte[] bytes(
            ValidatedTarget target,
            String step,
            Function<AzureDevOpsApi, ResponseEntity<byte[]>> call) {
        AtomicReference<byte[]> content = new AtomicReference<>();
        ProbeResult result =
                execute(
                        target,
                        step,
                        Outcome.NOT_FOUND,
                        api -> {
                            ResponseEntity<byte[]> entity = call.apply(api);
                            byte[] body = entity.getBody() == null ? new byte[0] : entity.getBody();
                            content.set(body);
                            byte[] head =
                                    Arrays.copyOf(
                                            body, Math.min(body.length, 4 * HTML_SNIFF_CHARS));
                            return ResponseEntity.status(entity.getStatusCode())
                                    .headers(entity.getHeaders())
                                    .body(head);
                        });
        if (result.rejection() != null) {
            throw toFailure(result.rejection());
        }
        return content.get();
    }

    /** Parses a JSON body; anything unreadable is a failed read, never a partial result. */
    static <T> T parse(JsonMapper json, String body, Class<T> type, String what) {
        T value;
        try {
            value = json.readValue(body, type);
        } catch (JacksonException e) {
            throw new ProviderFailure(Outcome.UNREACHABLE, "invalid " + what + " JSON", e);
        }
        if (value == null) {
            throw new ProviderFailure(Outcome.UNREACHABLE, "invalid " + what + " JSON");
        }
        return value;
    }

    private RawResponse fetch(Function<AzureDevOpsApi, ResponseEntity<byte[]>> call) {
        try {
            ResponseEntity<byte[]> entity = call.apply(api);
            byte[] bytes = entity.getBody() == null ? new byte[0] : entity.getBody();
            return new RawResponse(
                    entity.getStatusCode().value(),
                    entity.getHeaders().getContentType(),
                    new String(bytes, StandardCharsets.UTF_8),
                    bytes.length,
                    null);
        } catch (StatusFailure failure) {
            log.debug(
                    "Azure DevOps request failed with status {}: {}",
                    failure.status(),
                    failure.message());
            return new RawResponse(failure.status(), null, "", 0, failure.retryAfter());
        }
    }

    static ProviderFailure toFailure(ConnectionCheck check) {
        return new ProviderFailure(check.outcome(), check.detail(), check.retryAfter());
    }

    static Optional<ConnectionCheck> classify(
            RawResponse response, String step, Outcome notFound, Clock clock) {
        int status = response.status();
        HttpStatusCode code = HttpStatusCode.valueOf(status);
        if (status == HttpStatus.UNAUTHORIZED.value()
                || status == HttpStatus.NON_AUTHORITATIVE_INFORMATION.value()
                || code.is3xxRedirection()) {
            return Optional.of(
                    new ConnectionCheck(Outcome.UNAUTHORIZED, "http " + status + " on " + step));
        }
        if (status == HttpStatus.FORBIDDEN.value()) {
            return Optional.of(new ConnectionCheck(Outcome.MISSING_SCOPE, "http 403 on " + step));
        }
        if (status == HttpStatus.NOT_FOUND.value()) {
            return Optional.of(new ConnectionCheck(notFound, "http 404 on " + step));
        }
        if (status == HttpStatus.TOO_MANY_REQUESTS.value()) {
            String detail = "http 429 on " + step;
            return parseRetryAfter(response.retryAfter(), clock)
                    .map(wait -> new ConnectionCheck(Outcome.THROTTLED, detail, wait))
                    .or(() -> Optional.of(new ConnectionCheck(Outcome.THROTTLED, detail)));
        }
        if (!code.is2xxSuccessful()) {
            return Optional.of(
                    new ConnectionCheck(Outcome.UNREACHABLE, "http " + status + " on " + step));
        }
        if (isHtml(response.contentType(), response.body())) {
            return Optional.of(
                    new ConnectionCheck(Outcome.UNAUTHORIZED, "html login page on " + step));
        }
        return Optional.empty();
    }

    static Optional<Duration> parseRetryAfter(@Nullable String value, Clock clock) {
        if (value == null || value.isBlank()) {
            return Optional.empty();
        }
        String trimmed = value.trim();
        return parseRetrySeconds(trimmed).or(() -> parseRetryDate(trimmed, clock));
    }

    private static Optional<Duration> parseRetrySeconds(String value) {
        try {
            long seconds = Long.parseLong(value);
            return seconds >= 0
                    ? Optional.of(Duration.ofSeconds(Math.min(seconds, MAX_RETRY_SECONDS)))
                    : Optional.empty();
            // A Retry-After that is not whole seconds may be an HTTP date; the caller tries that
            // next.
        } catch (NumberFormatException ignored) {
            return Optional.empty();
        }
    }

    private static Optional<Duration> parseRetryDate(String value, Clock clock) {
        try {
            Instant retryAt =
                    ZonedDateTime.parse(value, DateTimeFormatter.RFC_1123_DATE_TIME).toInstant();
            Duration delay = Duration.between(Instant.now(clock), retryAt);
            Duration max = Duration.ofSeconds(MAX_RETRY_SECONDS);
            if (delay.isNegative()) {
                return Optional.of(Duration.ZERO);
            }
            return Optional.of(delay.compareTo(max) > 0 ? max : delay);
            // An unparseable Retry-After is advisory and server-supplied; no delay hint is the
            // correct fallback.
        } catch (DateTimeParseException ignored) {
            return Optional.empty();
        }
    }

    private static boolean isHtml(MediaType contentType, String body) {
        if (contentType != null
                && (MediaType.TEXT_HTML.isCompatibleWith(contentType)
                        || MediaType.APPLICATION_XHTML_XML.isCompatibleWith(contentType))) {
            return true;
        }
        int start = 0;
        while (start < body.length()
                && (body.charAt(start) == '\uFEFF' || Character.isWhitespace(body.charAt(start)))) {
            start++;
        }
        int end = Math.min(body.length(), start + HTML_SNIFF_CHARS);
        String lower = body.substring(start, end).toLowerCase(Locale.ROOT);
        return lower.startsWith("<!doctype html") || lower.startsWith("<html");
    }

    record ValidatedTarget(String base, String project, String host, String authHeader) {

        /** Never prints the Basic credentials. */
        @Override
        public String toString() {
            return "ValidatedTarget[base=" + base + ", project=" + project + ", authHeader=***]";
        }

        /** Base URL for the declarative client; path templates are appended and encoded. */
        UriBuilderFactory uriFactory() {
            DefaultUriBuilderFactory factory = new DefaultUriBuilderFactory(base);
            // Leave literal template parts alone ("$top" stays), encode only expanded values.
            factory.setEncodingMode(DefaultUriBuilderFactory.EncodingMode.VALUES_ONLY);
            return factory;
        }
    }

    record ValidationResult(@Nullable ValidatedTarget target, @Nullable ConnectionCheck rejection) {
        static ValidationResult fail(Outcome outcome, String detail) {
            return new ValidationResult(null, new ConnectionCheck(outcome, detail));
        }
    }

    record RawResponse(
            int status,
            @Nullable MediaType contentType,
            String body,
            int byteLength,
            @Nullable String retryAfter) {
        RawResponse(
                int status,
                @Nullable MediaType contentType,
                String body,
                @Nullable String retryAfter) {
            this(
                    status,
                    contentType,
                    body,
                    body.getBytes(StandardCharsets.UTF_8).length,
                    retryAfter);
        }
    }

    record ProbeResult(String body, int byteLength, @Nullable ConnectionCheck rejection) {
        Optional<ConnectionCheck> failure() {
            return Optional.ofNullable(rejection);
        }
    }
}
