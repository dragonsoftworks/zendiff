package com.dragonsoftworks.zendiff.core.internal;

import static org.assertj.core.api.Assertions.assertThat;

import com.dragonsoftworks.zendiff.core.Invalid;
import com.dragonsoftworks.zendiff.core.Throttled;
import com.dragonsoftworks.zendiff.core.Unavailable;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.test.json.AbstractJsonContentAssert;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResultAssert;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;
import java.util.List;

/** The advice alone (docs/spring/errors.md): app exceptions and {@code Retry-After} handling. */
class ProblemAdviceTest {

    static MockMvcTester mvc() {
        return MockMvcTester.of(
                List.of(new Thrower()), b -> b.setControllerAdvice(new ProblemAdvice()).build());
    }

    private final MockMvcTester mvc = mvc();

    @Test
    void unknownApiPathIs404WithHttpCode() {
        assertThat(mvc.get().uri("/api/nothing-here"))
                .hasStatus(HttpStatus.NOT_FOUND)
                .bodyJson()
                .extractingPath("$.code")
                .isEqualTo("http.404");
    }

    @Test
    void throttledIs503WithRetryAfterAndCode() {
        assertThat(mvc.get().uri("/throttled"))
                .hasStatus(HttpStatus.SERVICE_UNAVAILABLE)
                .hasHeader("Retry-After", "30")
                .bodyJson()
                .extractingPath("$.code")
                .isEqualTo("demo.throttled");
        assertThat(mvc.get().uri("/throttled"))
                .bodyJson()
                .extractingPath("$.detail")
                .isEqualTo("Too many requests");
    }

    @Test
    void negativeRetryAfterIsClampedToZero() {
        assertThat(mvc.get().uri("/throttled-negative")).hasHeader("Retry-After", "0");
    }

    @Test
    void subSecondRetryAfterRoundsUpToOneSecond() {
        assertThat(mvc.get().uri("/throttled-subsecond")).hasHeader("Retry-After", "1");
    }

    @Test
    void unavailableIs502WithCode() {
        assertThat(mvc.get().uri("/unavailable"))
                .hasStatus(HttpStatus.BAD_GATEWAY)
                .bodyJson()
                .extractingPath("$.code")
                .isEqualTo("demo.unavailable");
        assertThat(mvc.get().uri("/unavailable"))
                .bodyJson()
                .extractingPath("$.detail")
                .isEqualTo("Service unavailable");
    }

    @Test
    void appExceptionWithAFieldCarriesAnErrorsEntry() {
        AbstractJsonContentAssert<?> body =
                assertThat(mvc.get().uri("/field-error"))
                        .hasStatus(HttpStatus.UNPROCESSABLE_CONTENT)
                        .bodyJson();
        body.extractingPath("$.code").isEqualTo("demo.field");
        body.extractingPath("$.errors[0].field").isEqualTo("token");
        body.extractingPath("$.errors[0].code").isEqualTo("demo.field");
        body.extractingPath("$.errors[0].message").isEqualTo("Bad token");
    }

    @Test
    void lostUpdateIs409EditConflict() {
        assertThat(mvc.get().uri("/lost-update"))
                .hasStatus(HttpStatus.CONFLICT)
                .bodyJson()
                .extractingPath("$.code")
                .isEqualTo("edit.conflict");
    }

    @Test
    void unexpectedExceptionIs500WithCodeAndNoLeak() {
        MvcTestResultAssert response =
                assertThat(mvc.get().uri("/boom")).hasStatus(HttpStatus.INTERNAL_SERVER_ERROR);
        response.bodyJson().extractingPath("$.code").isEqualTo("http.500");
        response.bodyText().doesNotContain("secret user text");
    }

    record Named(@NotBlank String name) {}

    @RestController
    static class Thrower {

        @PostMapping("/validated")
        String validated(@Valid @RequestBody Named body) {
            return body.name();
        }

        @GetMapping("/throttled-negative")
        void throttledNegative() {
            throw new DemoThrottled(Duration.ofSeconds(-5));
        }

        @GetMapping("/throttled-subsecond")
        void throttledSubSecond() {
            throw new DemoThrottled(Duration.ofMillis(100));
        }

        @GetMapping("/field-error")
        void fieldError() {
            throw new FieldInvalid();
        }

        @GetMapping("/boom")
        void boom() {
            throw new IllegalStateException("secret user text");
        }

        @GetMapping("/lost-update")
        void lostUpdate() {
            throw new ObjectOptimisticLockingFailureException(Object.class, "id");
        }

        @GetMapping("/throttled")
        void throttled() {
            throw new DemoThrottled(Duration.ofSeconds(30));
        }

        @GetMapping("/unavailable")
        void unavailable() {
            throw new DemoUnavailable();
        }
    }

    static class DemoThrottled extends Throttled {
        private static final long serialVersionUID = 1L;

        DemoThrottled(Duration retryAfter) {
            super("demo.throttled", "Slow down", retryAfter);
        }
    }

    static class DemoUnavailable extends Unavailable {
        private static final long serialVersionUID = 1L;

        DemoUnavailable() {
            super("demo.unavailable", "Down");
        }
    }

    static class FieldInvalid extends Invalid {
        private static final long serialVersionUID = 1L;

        FieldInvalid() {
            super("demo.field", "Bad token", "token");
        }
    }
}
