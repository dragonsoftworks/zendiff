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

import java.net.InetAddress;
import java.net.URI;
import java.net.UnknownHostException;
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

    private final AzureDevOpsApi api;
    private final Clock clock;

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
        if (!isSafeSegment(target.project())) {
            return ValidationResult.fail(Outcome.PROJECT_NOT_FOUND, "invalid project name");
        }
        if (secret == null || secret.isBlank()) {
            return ValidationResult.fail(Outcome.UNAUTHORIZED, "missing token");
        }
        String base = target.serverUrl();
        Optional<URI> parsedBase = parseBaseUri(base);
        if (parsedBase.isEmpty()) {
            return ValidationResult.fail(Outcome.UNREACHABLE, "invalid server URL");
        }
        return new ValidationResult(
                new ValidatedTarget(
                        base,
                        target.project(),
                        parsedBase.get().getHost(),
                        basicAuthHeader(secret)),
                null);
    }

    ProbeResult execute(
            ValidatedTarget target,
            String step,
            boolean projectMissingIs404,
            Function<AzureDevOpsApi, ResponseEntity<byte[]>> call) {
        try {
            RawResponse response = fetch(call);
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

    private RawResponse fetch(Function<AzureDevOpsApi, ResponseEntity<byte[]>> call) {
        try {
            ResponseEntity<byte[]> entity = call.apply(api);
            byte[] bytes = entity.getBody() == null ? new byte[0] : entity.getBody();
            return new RawResponse(
                    entity.getStatusCode().value(),
                    entity.getHeaders().getContentType(),
                    new String(bytes, StandardCharsets.UTF_8),
                    null);
        } catch (StatusFailure failure) {
            return new RawResponse(failure.status(), null, "", failure.retryAfter());
        }
    }

    static ProviderFailure toFailure(ConnectionCheck check) {
        return new ProviderFailure(check.outcome(), check.detail(), check.retryAfter());
    }

    static Optional<ConnectionCheck> classify(
            RawResponse response, String step, boolean projectMissingIs404, Clock clock) {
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
            Outcome outcome = projectMissingIs404 ? Outcome.PROJECT_NOT_FOUND : Outcome.UNREACHABLE;
            return Optional.of(new ConnectionCheck(outcome, "http 404 on " + step));
        }
        if (status == HttpStatus.TOO_MANY_REQUESTS.value()) {
            return Optional.of(
                    new ConnectionCheck(
                            Outcome.THROTTLED,
                            "http 429 on " + step,
                            parseRetryAfter(response.retryAfter(), clock)));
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

    /** A project name is one path segment: no {@code .}, {@code ..} or separators. */
    private static boolean isSafeSegment(String project) {
        return !".".equals(project)
                && !"..".equals(project)
                && project.indexOf('/') < 0
                && project.indexOf('\\') < 0;
    }

    /**
     * An https URL with a host and nothing that would leak or corrupt paths (user info, query,
     * fragment), and not a loopback, unspecified or link-local (cloud metadata) address.
     */
    private static Optional<URI> parseBaseUri(String base) {
        try {
            URI uri = URI.create(base);
            String host = uri.getHost();
            boolean valid =
                    "https".equalsIgnoreCase(uri.getScheme())
                            && host != null
                            && !host.isBlank()
                            && uri.getRawUserInfo() == null
                            && uri.getRawQuery() == null
                            && uri.getRawFragment() == null
                            && !isLocalHost(host);
            return valid ? Optional.of(uri) : Optional.empty();
        } catch (IllegalArgumentException e) {
            return Optional.empty();
        }
    }

    /**
     * Literal addresses and {@code localhost} names only: resolving names here would not stop DNS
     * rebinding and would put a lookup in every validation.
     */
    private static boolean isLocalHost(String host) {
        String lower = host.toLowerCase(Locale.ROOT);
        if ("localhost".equals(lower) || lower.endsWith(".localhost")) {
            return true;
        }
        boolean literal =
                lower.startsWith("[")
                        || lower.chars().allMatch(c -> c == '.' || Character.isDigit(c));
        if (!literal) {
            return false;
        }
        try {
            InetAddress address = InetAddress.getByName(lower);
            return address.isLoopbackAddress()
                    || address.isAnyLocalAddress()
                    || address.isLinkLocalAddress();
        } catch (UnknownHostException e) {
            return true;
        }
    }

    private static String basicAuthHeader(String secret) {
        String credentials = ":" + secret;
        return "Basic "
                + Base64.getEncoder().encodeToString(credentials.getBytes(StandardCharsets.UTF_8));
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

    record ValidationResult(ValidatedTarget target, ConnectionCheck rejection) {
        static ValidationResult fail(Outcome outcome, String detail) {
            return new ValidationResult(null, new ConnectionCheck(outcome, detail));
        }
    }

    record RawResponse(
            int status,
            @Nullable MediaType contentType,
            String body,
            @Nullable String retryAfter) {}

    record ProbeResult(String body, ConnectionCheck rejection) {
        Optional<ConnectionCheck> failure() {
            return Optional.ofNullable(rejection);
        }
    }
}
