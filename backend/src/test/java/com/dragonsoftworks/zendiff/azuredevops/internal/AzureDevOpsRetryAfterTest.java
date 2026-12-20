package com.dragonsoftworks.zendiff.azuredevops.internal;

import static org.assertj.core.api.Assertions.assertThat;

import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsHttp.RawResponse;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.MediaType;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;

/** Retry-After parsing and HTML sniffing on a fixed clock; no HTTP needed. */
class AzureDevOpsRetryAfterTest {

    private static final Clock CLOCK =
            Clock.fixed(Instant.parse("2026-12-20T00:00:00Z"), ZoneOffset.UTC);

    @ParameterizedTest
    @CsvSource(
            delimiter = '|',
            value = {
                "120 | 120",
                "' 7 ' | 7",
                "0 | 0",
                "3600 | 3600",
                "86400 | 3600",
                "9223372036854775807 | 3600",
                "Sun, 20 Dec 2026 00:01:30 GMT | 90",
                "Sat, 19 Dec 2026 23:00:00 GMT | 0",
                "Wed, 21 Oct 2099 07:28:00 GMT | 3600"
            })
    void parsesSecondsAndDatesNeverNegative(String header, long seconds) {
        assertThat(AzureDevOpsHttp.parseRetryAfter(header, CLOCK))
                .isEqualTo(Duration.ofSeconds(seconds));
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "  ", "-5", "soon", "12.5", "Sun, 32 Dec 2026 00:00:00 GMT"})
    void negativeOrMalformedValuesAreIgnored(String header) {
        assertThat(AzureDevOpsHttp.parseRetryAfter(header, CLOCK)).isNull();
    }

    @Test
    void missingHeaderIsThrottledWithoutAWait() {
        Optional<ConnectionCheck> check =
                AzureDevOpsHttp.classify(
                        new RawResponse(429, null, "", null), "s", Outcome.UNREACHABLE, CLOCK);

        assertThat(check)
                .hasValueSatisfying(c -> {
                    assertThat(c.outcome()).isEqualTo(Outcome.THROTTLED);
                    assertThat(c.retryAfter()).isNull();
                });
    }

    @Test
    void serviceUnavailableWithRetryAfterIsThrottled() {
        assertThat(
                        AzureDevOpsHttp.classify(
                                new RawResponse(503, null, "", "30"),
                                "s",
                                Outcome.UNREACHABLE,
                                CLOCK))
                .hasValueSatisfying(c -> {
                    assertThat(c.outcome()).isEqualTo(Outcome.THROTTLED);
                    assertThat(c.retryAfter()).isEqualTo(Duration.ofSeconds(30));
                });
    }

    @Test
    void serviceUnavailableWithoutRetryAfterIsUnreachable() {
        assertThat(
                        AzureDevOpsHttp.classify(
                                new RawResponse(503, null, "", null),
                                "s",
                                Outcome.UNREACHABLE,
                                CLOCK))
                .hasValueSatisfying(c -> assertThat(c.outcome()).isEqualTo(Outcome.UNREACHABLE));
    }

    @Test
    void xhtmlContentTypeIsASignInPage() {
        assertThat(
                        AzureDevOpsHttp.classify(
                                new RawResponse(200, MediaType.APPLICATION_XHTML_XML, "{}", null),
                                "s",
                                Outcome.UNREACHABLE,
                                CLOCK))
                .hasValueSatisfying(c -> assertThat(c.outcome()).isEqualTo(Outcome.UNAUTHORIZED));
    }

    @ParameterizedTest
    @ValueSource(
            strings = {
                "\n\t  <!DOCTYPE html><html>",
                "   <HTML lang=\"en\">",
                "\uFEFF<!DOCTYPE html><html>",
                "\uFEFF  <html>"
            })
    void htmlBodyAfterLeadingWhitespaceIsASignInPage(String body) {
        assertThat(
                        AzureDevOpsHttp.classify(
                                new RawResponse(200, MediaType.APPLICATION_JSON, body, null),
                                "s",
                                Outcome.UNREACHABLE,
                                CLOCK))
                .hasValueSatisfying(c -> assertThat(c.outcome()).isEqualTo(Outcome.UNAUTHORIZED));
    }
}
