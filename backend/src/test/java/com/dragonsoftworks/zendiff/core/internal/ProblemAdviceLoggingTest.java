package com.dragonsoftworks.zendiff.core.internal;

import static org.assertj.core.api.Assertions.assertThat;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;

import com.dragonsoftworks.zendiff.core.AppException;
import com.dragonsoftworks.zendiff.core.Throttled;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;

import java.time.Duration;

/** A 5xx AppException is logged with its type and cause; a 4xx is not. */
class ProblemAdviceLoggingTest {

    private final ProblemAdvice advice = new ProblemAdvice();
    private final ListAppender<ILoggingEvent> appender = new ListAppender<>();
    private Logger logger;

    @BeforeEach
    void attach() {
        logger = adviceLogger();
        appender.start();
        logger.addAppender(appender);
    }

    private static Logger adviceLogger() {
        if (LoggerFactory.getLogger(ProblemAdvice.class) instanceof Logger logback) {
            return logback;
        }
        throw new AssertionError("tests log through Logback");
    }

    @AfterEach
    void detach() {
        logger.detachAppender(appender);
        appender.stop();
    }

    @Test
    void serverErrorIsLoggedWithTypeAndCauseButNotTheMessage() {
        advice.handleApp(
                new TestFailure(
                        HttpStatus.BAD_GATEWAY,
                        "x.unavailable",
                        "user text",
                        new IllegalStateException("socket closed")));

        assertThat(appender.list).hasSize(1);
        ILoggingEvent event = appender.list.get(0);
        assertThat(event.getLevel()).isEqualTo(Level.WARN);
        assertThat(event.getFormattedMessage()).contains("TestFailure", "502", "x.unavailable");
        assertThat(event.getThrowableProxy().getMessage()).contains("socket closed");
        assertThat(event.getFormattedMessage()).doesNotContain("user text");
        assertThat(event.getThrowableProxy().getMessage()).doesNotContain("user text");
    }

    @Test
    void clientErrorIsNotLogged() {
        advice.handleApp(new TestFailure(HttpStatus.NOT_FOUND, "x.gone", "gone", null));

        assertThat(appender.list).isEmpty();
    }

    @Test
    void throttledIsLoggedAndKeepsRetryAfter() {
        ResponseEntity<ProblemDetail> response = advice.handleThrottled(new TestThrottled());

        assertThat(response.getHeaders().getFirst("Retry-After")).isEqualTo("3");
        assertThat(response.getBody().getStatus()).isEqualTo(503);
        assertThat(appender.list).hasSize(1);
        assertThat(appender.list.get(0).getLevel()).isEqualTo(Level.WARN);
        assertThat(appender.list.get(0).getFormattedMessage())
                .contains("TestThrottled", "503", "x.throttled");
    }

    private static final class TestThrottled extends Throttled {
        private static final long serialVersionUID = 1L;

        TestThrottled() {
            super("x.throttled", "slow down", Duration.ofSeconds(3));
        }
    }

    private static final class TestFailure extends AppException {
        private static final long serialVersionUID = 1L;

        TestFailure(HttpStatus status, String code, String message, Throwable cause) {
            super(status, code, message, null, cause);
        }
    }
}
