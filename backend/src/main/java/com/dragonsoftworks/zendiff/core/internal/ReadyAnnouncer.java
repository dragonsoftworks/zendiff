package com.dragonsoftworks.zendiff.core.internal;

import lombok.RequiredArgsConstructor;

import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.boot.web.server.context.WebServerApplicationContext;
import org.springframework.context.event.EventListener;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

/** Prints the line Tauri waits for (desktop.md section 2 step 4). */
@Component
@RequiredArgsConstructor
class ReadyAnnouncer {

    private final Environment environment;

    @EventListener(ApplicationReadyEvent.class)
    void announce(ApplicationReadyEvent event) {
        if (!(event.getApplicationContext() instanceof WebServerApplicationContext)) {
            return; // a mock web environment (module tests) binds no port
        }
        String port = environment.getProperty("local.server.port");
        if (port == null) {
            throw new IllegalStateException("No local.server.port: cannot announce APP_READY");
        }
        System.out.println("APP_READY port=" + port); // NOPMD: launch protocol line read by Tauri
    }
}
