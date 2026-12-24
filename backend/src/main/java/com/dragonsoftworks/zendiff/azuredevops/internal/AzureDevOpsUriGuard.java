package com.dragonsoftworks.zendiff.azuredevops.internal;

import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;

import org.springframework.web.util.UriComponentsBuilder;

import java.net.InetAddress;
import java.net.URI;
import java.net.UnknownHostException;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Locale;
import java.util.Optional;

/**
 * Validates Azure DevOps target URLs, path segments, and numeric IPv4 literals against SSRF and
 * path-injection edge cases.
 */
final class AzureDevOpsUriGuard {

    private static final long MAX_UINT32 = 0xFFFF_FFFFL;

    private AzureDevOpsUriGuard() {}

    static AzureDevOpsHttp.ValidationResult validate(ConnectionTarget target, String secret) {
        if (target == null || target.serverUrl() == null || target.serverUrl().isBlank()) {
            return AzureDevOpsHttp.ValidationResult.fail(Outcome.UNREACHABLE, "missing server URL");
        }
        if (target.project() == null || target.project().isBlank()) {
            return AzureDevOpsHttp.ValidationResult.fail(
                    Outcome.PROJECT_NOT_FOUND, "missing project");
        }
        if (!isSafeSegment(target.project())) {
            return AzureDevOpsHttp.ValidationResult.fail(
                    Outcome.PROJECT_NOT_FOUND, "invalid project name");
        }
        return validateServer(target, secret);
    }

    /** The server URL and secret only: listing projects has no project yet. */
    static AzureDevOpsHttp.ValidationResult validateServer(ConnectionTarget target, String secret) {
        if (target == null || target.serverUrl() == null || target.serverUrl().isBlank()) {
            return AzureDevOpsHttp.ValidationResult.fail(Outcome.UNREACHABLE, "missing server URL");
        }
        if (secret == null || secret.isBlank()) {
            return AzureDevOpsHttp.ValidationResult.fail(Outcome.UNAUTHORIZED, "missing token");
        }
        String base = target.serverUrl();
        Optional<URI> parsedBase = parseBaseUri(base);
        if (parsedBase.isEmpty()) {
            return AzureDevOpsHttp.ValidationResult.fail(Outcome.UNREACHABLE, "invalid server URL");
        }
        return new AzureDevOpsHttp.ValidationResult(
                new AzureDevOpsHttp.ValidatedTarget(
                        base,
                        target.project() == null ? "" : target.project(),
                        parsedBase.orElseThrow().getHost(),
                        basicAuthHeader(secret)),
                null);
    }

    /**
     * A builder on {@code base}, an already encoded server URL that passes the target checks.
     *
     * @throws IllegalArgumentException for any other URL
     */
    static UriComponentsBuilder web(String base) {
        if (parseBaseUri(base).isEmpty()) {
            throw new IllegalArgumentException("not a safe server URL");
        }
        return UriComponentsBuilder.fromUriString(base);
    }

    /** A single path segment: no {@code .}, {@code ..} or path separators. */
    static boolean isSafeSegment(String value) {
        return !value.isBlank()
                && value.chars().noneMatch(Character::isISOControl)
                && !".".equals(value)
                && !"..".equals(value)
                && value.indexOf('/') < 0
                && value.indexOf('\\') < 0;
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
            // A malformed URI is simply not valid; the empty result is the answer, and the input
            // stays out of logs.
        } catch (IllegalArgumentException ignored) {
            return Optional.empty();
        }
    }

    /**
     * Literal addresses and {@code localhost} names only: resolving names here would not stop DNS
     * rebinding and would put a lookup in every validation.
     */
    private static boolean isLocalHost(String host) {
        String lower = stripTrailingDot(host.toLowerCase(Locale.ROOT));
        if ("localhost".equals(lower) || lower.endsWith(".localhost")) {
            return true;
        }
        if (lower.startsWith("[")) {
            return isLocalIpv6(lower);
        }
        if (looksLikeNumericIpv4(lower)) {
            return parseInetAton(lower).map(AzureDevOpsUriGuard::isLocalIpv4).orElse(true);
        }
        return false;
    }

    private static String stripTrailingDot(String host) {
        return host.endsWith(".") && host.length() > 1
                ? host.substring(0, host.length() - 1)
                : host;
    }

    private static boolean isLocalIpv6(String bracketed) {
        try {
            InetAddress address = InetAddress.getByName(bracketed);
            return address.isLoopbackAddress()
                    || address.isAnyLocalAddress()
                    || address.isLinkLocalAddress();
            // An address that cannot be parsed fails closed: treated as local and so rejected.
        } catch (UnknownHostException ignored) {
            return true;
        }
    }

    /** Matches dot-separated parts that could be interpreted by {@code inet_aton} parsers. */
    private static boolean looksLikeNumericIpv4(String host) {
        if (host.isEmpty()) {
            return false;
        }
        String[] parts = host.split("\\.", -1);
        if (parts.length > 4) {
            return false;
        }
        for (String part : parts) {
            if (!isNumericIpv4Part(part)) {
                return false;
            }
        }
        return true;
    }

    private static boolean isNumericIpv4Part(String part) {
        if (part.isEmpty()) {
            return false;
        }
        if (part.startsWith("0x")) {
            return part.length() > 2
                    && part.substring(2).chars().allMatch(AzureDevOpsUriGuard::isHexDigit);
        }
        return part.chars().allMatch(c -> c >= '0' && c <= '9');
    }

    /**
     * Strict POSIX {@code inet_aton} parser supporting decimal, octal, hex, short dotted (1-4
     * parts), and mixed forms. Returns empty on invalid digits or overflow.
     */
    private static Optional<Long> parseInetAton(String host) {
        String[] parts = host.split("\\.", -1);
        if (parts.length < 1 || parts.length > 4) {
            return Optional.empty();
        }
        long[] values = new long[parts.length];
        for (int i = 0; i < parts.length; i++) {
            Optional<Long> parsed = parsePart(parts[i]);
            if (parsed.isEmpty()) {
                return Optional.empty();
            }
            values[i] = parsed.orElseThrow();
        }
        return combineParts(values);
    }

    private static Optional<Long> parsePart(String part) {
        int radix = 10;
        String digits = part;
        if (part.startsWith("0x")) {
            radix = 16;
            digits = part.substring(2);
        } else if (part.startsWith("0") && part.length() > 1) {
            radix = 8;
            digits = part.substring(1);
        }
        if (digits.isEmpty()) {
            return Optional.empty();
        }
        long value = 0;
        for (int i = 0; i < digits.length(); i++) {
            int digit = Character.digit(digits.charAt(i), radix);
            if (digit < 0) {
                return Optional.empty();
            }
            value = value * radix + digit;
            if (value > MAX_UINT32) {
                return Optional.empty();
            }
        }
        return Optional.of(value);
    }

    private static Optional<Long> combineParts(long[] values) {
        int last = values.length - 1;
        for (int i = 0; i < last; i++) {
            if (values[i] > 0xFFL) {
                return Optional.empty();
            }
        }
        return switch (values.length) {
            case 1 -> Optional.of(values[0]);
            case 2 ->
                    values[1] <= 0xFF_FFFFL
                            ? Optional.of((values[0] << 24) | values[1])
                            : Optional.empty();
            case 3 ->
                    values[2] <= 0xFFFFL
                            ? Optional.of((values[0] << 24) | (values[1] << 16) | values[2])
                            : Optional.empty();
            case 4 ->
                    values[3] <= 0xFFL
                            ? Optional.of(
                                    (values[0] << 24)
                                            | (values[1] << 16)
                                            | (values[2] << 8)
                                            | values[3])
                            : Optional.empty();
            default -> Optional.empty();
        };
    }

    /** Rejects 127.0.0.0/8 (loopback), 0.0.0.0/8 (unspecified), and 169.254.0.0/16 (link-local). */
    private static boolean isLocalIpv4(long address) {
        long topOctet = address >>> 24;
        long topTwoOctets = address >>> 16;
        return topOctet == 127L || topOctet == 0L || topTwoOctets == 0xA9FEL;
    }

    private static boolean isHexDigit(int c) {
        return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f');
    }

    private static String basicAuthHeader(String secret) {
        String credentials = ":" + secret;
        return "Basic "
                + Base64.getEncoder().encodeToString(credentials.getBytes(StandardCharsets.UTF_8));
    }
}
