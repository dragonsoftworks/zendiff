package com.dragonsoftworks.zendiff.azuredevops.internal;

import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import org.jspecify.annotations.Nullable;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.client.ClientHttpResponse;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.Base64;
import java.util.Locale;
import java.util.Optional;

/**
 * Low-level HTTP transport and response classification for Azure DevOps REST calls. Never logs
 * credentials or response bodies.
 */
@Slf4j
@RequiredArgsConstructor
class AzureDevOpsHttp {

    static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(10);
    static final Duration READ_TIMEOUT = Duration.ofSeconds(30);
    static final int MAX_BODY_BYTES = 256 * 1024;
    static final int MAX_LIST_BODY_BYTES = 4 * 1024 * 1024;

    private static final int HTML_SNIFF_CHARS = 64;

    private final RestClient restClient;
    private final Clock clock;

    AzureDevOpsHttp(RestClient restClient) {
        this(restClient, Clock.systemUTC());
    }

    static RestClient defaultRestClient() {
        HttpClient httpClient = // NOPMD: owned by JdkClientHttpRequestFactory for the app lifetime
                HttpClient.newBuilder()
                        .connectTimeout(CONNECT_TIMEOUT)
                        // Redirects on API calls lead to sign-in pages; never forward Basic auth.
                        .followRedirects(HttpClient.Redirect.NEVER)
                        .build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(httpClient);
        factory.setReadTimeout(READ_TIMEOUT);
        return RestClient.builder().requestFactory(factory).build();
    }

    static ValidatedTarget requireValid(ConnectionTarget target, String secret) {
        ValidationResult validation = validate(target, secret);
        if (validation.rejection() != null) {
            throw toFailure(validation.rejection());
        }
        return validation.target();
    }

    static ValidationResult validate(ConnectionTarget target, String secret) {
        if (target == null || target.serverUrl() == null || target.serverUrl().isBlank()) {
            return ValidationResult.fail(Outcome.UNREACHABLE, "missing server URL");
        }
        if (target.project() == null || target.project().isBlank()) {
            return ValidationResult.fail(Outcome.PROJECT_NOT_FOUND, "missing project");
        }
        if (secret == null || secret.isBlank()) {
            return ValidationResult.fail(Outcome.UNAUTHORIZED, "missing token");
        }
        String base = target.serverUrl().trim().replaceAll("/+$", "");
        Optional<URI> parsedBase = parseBaseUri(base);
        if (parsedBase.isEmpty()) {
            return ValidationResult.fail(Outcome.UNREACHABLE, "invalid server URL");
        }
        return new ValidationResult(
                new ValidatedTarget(
                        base,
                        target.project().trim(),
                        parsedBase.get().getHost(),
                        basicAuthHeader(secret)),
                null);
    }

    ProbeResult executeGet(
            URI uri,
            ValidatedTarget target,
            String step,
            boolean projectMissingIs404,
            int maxBodyBytes) {
        try {
            RawResponse response =
                    restClient
                            .get()
                            .uri(uri)
                            .header(HttpHeaders.AUTHORIZATION, target.authHeader())
                            .accept(MediaType.APPLICATION_JSON)
                            .exchange((req, res) ->
                                    readResponse(res.getStatusCode().value(), res, maxBodyBytes));
            Optional<ConnectionCheck> failure =
                    classify(response, step, projectMissingIs404, clock);
            failure.ifPresent(check ->
                    log.debug(
                            "Azure DevOps call failed at {} on {}: {} ({})",
                            step,
                            target.host(),
                            check.outcome(),
                            check.detail()));
            return failure.isPresent()
                    ? new ProbeResult(null, failure.get())
                    : new ProbeResult(response.body(), null);
        } catch (RestClientException | IllegalArgumentException e) {
            log.debug(
                    "Azure DevOps transport error at {} on {}: {}",
                    step,
                    target.host(),
                    e.getClass().getSimpleName());
            return new ProbeResult(
                    null,
                    new ConnectionCheck(
                            Outcome.UNREACHABLE,
                            step + " failed: " + e.getClass().getSimpleName()));
        }
    }

    static ProviderFailure toFailure(ConnectionCheck check) {
        return new ProviderFailure(check.outcome(), check.detail(), check.retryAfter());
    }

    static Optional<ConnectionCheck> classify(
            RawResponse response, String step, boolean projectMissingIs404) {
        return classify(response, step, projectMissingIs404, Clock.systemUTC());
    }

    static Optional<ConnectionCheck> classify(
            RawResponse response, String step, boolean projectMissingIs404, Clock clock) {
        int status = response.status();
        if (status == 401 || status == 203 || (status >= 300 && status < 400)) {
            return Optional.of(
                    new ConnectionCheck(Outcome.UNAUTHORIZED, "http " + status + " on " + step));
        }
        if (status == 403) {
            return Optional.of(new ConnectionCheck(Outcome.MISSING_SCOPE, "http 403 on " + step));
        }
        if (status == 404) {
            Outcome outcome = projectMissingIs404 ? Outcome.PROJECT_NOT_FOUND : Outcome.UNREACHABLE;
            return Optional.of(new ConnectionCheck(outcome, "http 404 on " + step));
        }
        if (status == 429) {
            return Optional.of(
                    new ConnectionCheck(
                            Outcome.THROTTLED,
                            "http 429 on " + step,
                            parseRetryAfter(response.retryAfter(), clock)));
        }
        if (status < 200 || status >= 300) {
            return Optional.of(
                    new ConnectionCheck(Outcome.UNREACHABLE, "http " + status + " on " + step));
        }
        if (isHtml(response.contentType(), response.body())) {
            return Optional.of(
                    new ConnectionCheck(Outcome.UNAUTHORIZED, "html login page on " + step));
        }
        return Optional.empty();
    }

    @Nullable
    static Duration parseRetryAfter(@Nullable String value, Clock clock) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String trimmed = value.trim();
        return parseRetrySeconds(trimmed).or(() -> parseRetryDate(trimmed, clock)).orElse(null);
    }

    private static Optional<Duration> parseRetrySeconds(String value) {
        try {
            long seconds = Long.parseLong(value);
            return seconds >= 0 ? Optional.of(Duration.ofSeconds(seconds)) : Optional.empty();
        } catch (NumberFormatException e) {
            return Optional.empty();
        }
    }

    private static Optional<Duration> parseRetryDate(String value, Clock clock) {
        try {
            Instant retryAt =
                    ZonedDateTime.parse(value, DateTimeFormatter.RFC_1123_DATE_TIME).toInstant();
            Duration delay = Duration.between(Instant.now(clock), retryAt);
            return Optional.of(delay.isNegative() ? Duration.ZERO : delay);
        } catch (DateTimeParseException e) {
            return Optional.empty();
        }
    }

    private static RawResponse readResponse(
            int status, ClientHttpResponse response, int maxBodyBytes) throws IOException {
        MediaType contentType = response.getHeaders().getContentType();
        String retryAfter = response.getHeaders().getFirst(HttpHeaders.RETRY_AFTER);
        try (InputStream body = response.getBody()) {
            byte[] bytes = body.readNBytes(maxBodyBytes);
            return new RawResponse(
                    status, contentType, new String(bytes, StandardCharsets.UTF_8), retryAfter);
        }
    }

    private static boolean isHtml(MediaType contentType, String body) {
        if (contentType != null
                && (MediaType.TEXT_HTML.isCompatibleWith(contentType)
                        || MediaType.APPLICATION_XHTML_XML.isCompatibleWith(contentType))) {
            return true;
        }
        String trimmed = body.stripLeading();
        String prefix =
                trimmed.length() > HTML_SNIFF_CHARS
                        ? trimmed.substring(0, HTML_SNIFF_CHARS)
                        : trimmed;
        String lower = prefix.toLowerCase(Locale.ROOT);
        return lower.startsWith("<!doctype html") || lower.startsWith("<html");
    }

    private static Optional<URI> parseBaseUri(String base) {
        try {
            URI uri = URI.create(base);
            String scheme = uri.getScheme();
            String host = uri.getHost();
            boolean validScheme =
                    "https".equalsIgnoreCase(scheme) || "http".equalsIgnoreCase(scheme);
            return validScheme && host != null && !host.isBlank()
                    ? Optional.of(uri)
                    : Optional.empty();
        } catch (IllegalArgumentException e) {
            return Optional.empty();
        }
    }

    private static String basicAuthHeader(String secret) {
        String credentials = ":" + secret;
        return "Basic "
                + Base64.getEncoder().encodeToString(credentials.getBytes(StandardCharsets.UTF_8));
    }

    record ValidatedTarget(String base, String project, String host, String authHeader) {}

    record ValidationResult(ValidatedTarget target, ConnectionCheck rejection) {
        static ValidationResult fail(Outcome outcome, String detail) {
            return new ValidationResult(null, new ConnectionCheck(outcome, detail));
        }
    }

    record RawResponse(
            int status, MediaType contentType, String body, @Nullable String retryAfter) {}

    record ProbeResult(String body, ConnectionCheck rejection) {
        Optional<ConnectionCheck> failure() {
            return Optional.ofNullable(rejection);
        }
    }
}
