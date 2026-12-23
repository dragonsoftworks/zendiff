package com.dragonsoftworks.zendiff.core;

import jakarta.servlet.http.HttpServletRequest;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

/**
 * Logs one {@code WARN} line per frontend error report (code {@code client.error}), stores nothing,
 * and refuses a client over {@value #MAX_PER_WINDOW} reports per minute with {@link
 * ClientErrorThrottled}. Tracks at most {@value #MAX_CLIENTS} clients per window (a new client is
 * refused while all are live, so the map cannot grow without bound). Logs only the report's own
 * fields, never headers or request bodies.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ClientErrorService {

    static final int MAX_PER_WINDOW = 20;
    static final Duration WINDOW = Duration.ofMinutes(1);
    static final int MAX_CLIENTS = 1000;

    private final Clock clock;
    private final ConcurrentMap<String, Window> windows = new ConcurrentHashMap<>();

    /** Records one report, keyed by the request's peer address (rule 27: via ClientAddress). */
    public void report(HttpServletRequest http, ClientErrorRequest report) {
        report(ClientAddress.of(http), report);
    }

    /**
     * Logs an error the frontend reports; throttled per client, so a flood is refused with a retry
     * time.
     */
    public void report(String client, ClientErrorRequest report) {
        Instant now = Instant.now(clock);
        if (windows.size() >= MAX_CLIENTS) {
            windows.values().removeIf(w -> !w.start().plus(WINDOW).isAfter(now));
            if (windows.size() >= MAX_CLIENTS && !windows.containsKey(client)) {
                // Still full of live windows: refuse a new client until one expires, so the map
                // stays bounded.
                throw new ClientErrorThrottled(WINDOW);
            }
        }
        Window window =
                windows.compute(
                        client,
                        (k, w) ->
                                w == null || !w.start().plus(WINDOW).isAfter(now)
                                        ? new Window(now, 1)
                                        : new Window(w.start(), w.count() + 1));
        if (window.count() > MAX_PER_WINDOW) {
            throw new ClientErrorThrottled(
                    Duration.between(now, window.start().plus(WINDOW)).plusSeconds(1));
        }
        log.warn(
                "client.error message={} route={} appVersion={} stack={}",
                oneLine(report.message()),
                oneLine(report.route()),
                oneLine(report.appVersion()),
                oneLine(report.stack()));
    }

    private static String oneLine(@Nullable String text) {
        return Optional.ofNullable(text).map(t -> t.replaceAll("[\\r\\n\\t]+", " | ")).orElse("");
    }

    private record Window(Instant start, int count) {}
}
