package com.dragonsoftworks.zendiff.core.internal;

import lombok.RequiredArgsConstructor;

import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

/** Prints the line Tauri waits for (desktop.md section 2 step 4). */
@Component
@RequiredArgsConstructor
class ReadyAnnouncer {

    private final Environment environment;

    @EventListener(ApplicationReadyEvent.class)
    void announce() {
        String port = environment.getProperty("local.server.port", "0");
        System.out.println("APP_READY port=" + port); // NOPMD: launch protocol line read by Tauri
    }
}
