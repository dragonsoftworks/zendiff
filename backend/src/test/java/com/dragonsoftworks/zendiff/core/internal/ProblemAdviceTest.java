package com.dragonsoftworks.zendiff.core.internal;

import static org.assertj.core.api.Assertions.assertThat;

import com.dragonsoftworks.zendiff.core.Invalid;
import com.dragonsoftworks.zendiff.core.Throttled;
import com.dragonsoftworks.zendiff.core.Unavailable;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;

import org.junit.jupiter.api.Test;
import org.springframework.data.core.PropertyReferenceException;
import org.springframework.data.core.TypeInformation;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

import java.time.Duration;
import java.util.List;

/** The advice alone (spring.md section 3): every error leaves with a {@code code}. */
class ProblemAdviceTest {

    private final MockMvcTester mvc =
            MockMvcTester.of(
                    List.of(new Thrower()),
                    b -> b.setControllerAdvice(new ProblemAdvice()).build());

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
    }

    @Test
    void negativeRetryAfterIsClampedToZero() {
        assertThat(mvc.get().uri("/throttled-negative")).hasHeader("Retry-After", "0");
    }

    @Test
    void unavailableIs502WithCode() {
        assertThat(mvc.get().uri("/unavailable"))
                .hasStatus(HttpStatus.BAD_GATEWAY)
                .bodyJson()
                .extractingPath("$.code")
                .isEqualTo("demo.unavailable");
    }

    @Test
    void appExceptionWithAFieldCarriesAnErrorsEntry() {
        var body =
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
    void blankFieldGetsKebabValidationCode() {
        var body =
                assertThat(
                                mvc.post()
                                        .uri("/validated")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"name\":\"\"}"))
                        .hasStatus(HttpStatus.BAD_REQUEST)
                        .bodyJson();
        body.extractingPath("$.code").isEqualTo("validation");
        body.extractingPath("$.errors[0].field").isEqualTo("name");
        body.extractingPath("$.errors[0].code").isEqualTo("validation.not-blank");
    }

    @Test
    void malformedJsonIs400WithHttpCode() {
        assertThat(
                        mvc.post()
                                .uri("/validated")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{not json"))
                .hasStatus(HttpStatus.BAD_REQUEST)
                .bodyJson()
                .extractingPath("$.code")
                .isEqualTo("http.400");
    }

    @Test
    void wrongMethodIs405WithHttpCode() {
        assertThat(mvc.post().uri("/boom"))
                .hasStatus(HttpStatus.METHOD_NOT_ALLOWED)
                .bodyJson()
                .extractingPath("$.code")
                .isEqualTo("http.405");
    }

    @Test
    void wrongMediaTypeIs415WithHttpCode() {
        assertThat(
                        mvc.post()
                                .uri("/validated")
                                .contentType(MediaType.TEXT_PLAIN)
                                .content("{\"name\":\"x\"}"))
                .hasStatus(HttpStatus.UNSUPPORTED_MEDIA_TYPE)
                .bodyJson()
                .extractingPath("$.code")
                .isEqualTo("http.415");
    }

    @Test
    void uploadTooLargeIs413WithCode() {
        assertThat(mvc.get().uri("/too-large"))
                .hasStatus(HttpStatus.CONTENT_TOO_LARGE)
                .bodyJson()
                .extractingPath("$.code")
                .isEqualTo("upload.too-large");
    }

    @Test
    void badSortIs400WithFixedDetailThatLeaksNoPropertyName() {
        var body =
                assertThat(mvc.get().uri("/bad-sort")).hasStatus(HttpStatus.BAD_REQUEST).bodyJson();
        body.extractingPath("$.code").isEqualTo("paging.bad-sort");
        body.extractingPath("$.detail").isEqualTo("Invalid sort field");
    }

    @Test
    void unexpectedExceptionIs500WithCodeAndNoLeak() {
        var response =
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
            throw new NegativeThrottled();
        }

        @GetMapping("/field-error")
        void fieldError() {
            throw new FieldError();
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
            throw new DemoThrottled();
        }

        @GetMapping("/unavailable")
        void unavailable() {
            throw new DemoUnavailable();
        }

        @GetMapping("/too-large")
        void tooLarge() {
            throw new MaxUploadSizeExceededException(1024);
        }

        @GetMapping("/bad-sort")
        void badSort() {
            throw new PropertyReferenceException(
                    "nope", TypeInformation.of(Named.class), List.of());
        }
    }

    static class DemoThrottled extends Throttled {
        private static final long serialVersionUID = 1L;

        DemoThrottled() {
            super("demo.throttled", "Slow down", Duration.ofSeconds(30));
        }
    }

    static class DemoUnavailable extends Unavailable {
        private static final long serialVersionUID = 1L;

        DemoUnavailable() {
            super("demo.unavailable", "Down");
        }
    }

    static class FieldError extends Invalid {
        private static final long serialVersionUID = 1L;

        FieldError() {
            super("demo.field", "Bad token", "token");
        }
    }

    static class NegativeThrottled extends Throttled {
        private static final long serialVersionUID = 1L;

        NegativeThrottled() {
            super("demo.throttled", "Slow down", Duration.ofSeconds(-5));
        }
    }
}
