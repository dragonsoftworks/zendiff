package com.dragonsoftworks.zendiff;

import org.springframework.boot.SpringApplication;

/** Dev entry on the test classpath: {@code ./mvnw spring-boot:test-run} (see {@code make demo}). */
public final class TestZendiffApplication {

    private TestZendiffApplication() {}

    public static void main(String[] args) {
        SpringApplication.from(ZendiffApplication::main).with(DevFixtures.class).run(args);
    }
}
