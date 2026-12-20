package com.dragonsoftworks.zendiff.core.internal;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.dragonsoftworks.zendiff.core.Throttled;
import com.dragonsoftworks.zendiff.core.Unavailable;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;

import org.junit.jupiter.api.Test;
import org.springframework.data.core.PropertyReferenceException;
import org.springframework.data.core.TypeInformation;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

import java.time.Duration;
import java.util.List;

/** The advice alone (spring.md section 3): every error leaves with a {@code code}. */
class ProblemAdviceTest {

    private final MockMvc mvc =
            MockMvcBuilders.standaloneSetup(new Thrower())
                    .setControllerAdvice(new ProblemAdvice())
                    .build();

    @Test
    void unknownApiPathIs404WithHttpCode() throws Exception {
        mvc.perform(get("/api/nothing-here"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("http.404"));
    }

    @Test
    void throttledIs503WithRetryAfterAndCode() throws Exception {
        mvc.perform(get("/throttled"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(header().string("Retry-After", "30"))
                .andExpect(jsonPath("$.code").value("demo.throttled"));
    }

    @Test
    void unavailableIs502WithCode() throws Exception {
        mvc.perform(get("/unavailable"))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.code").value("demo.unavailable"));
    }

    @Test
    void lostUpdateIs409EditConflict() throws Exception {
        mvc.perform(get("/lost-update"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("edit.conflict"));
    }

    @Test
    void blankFieldGetsKebabValidationCode() throws Exception {
        mvc.perform(post("/validated").contentType("application/json").content("{\"name\":\"\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("validation"))
                .andExpect(jsonPath("$.errors[0].field").value("name"))
                .andExpect(jsonPath("$.errors[0].code").value("validation.not-blank"));
    }

    @Test
    void uploadTooLargeIs413WithCode() throws Exception {
        mvc.perform(get("/too-large"))
                .andExpect(status().isContentTooLarge())
                .andExpect(jsonPath("$.code").value("upload.too-large"));
    }

    @Test
    void badSortIs400WithPagingCode() throws Exception {
        mvc.perform(get("/bad-sort"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("paging.bad-sort"))
                .andExpect(jsonPath("$.detail").value(containsString("nope")));
    }

    @Test
    void unexpectedExceptionIs500WithCodeAndNoLeak() throws Exception {
        mvc.perform(get("/boom"))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.code").value("http.500"))
                .andExpect(content().string(not(containsString("secret user text"))));
    }

    record Named(@NotBlank String name) {}

    @RestController
    static class Thrower {

        @PostMapping("/validated")
        String validated(@Valid @RequestBody Named body) {
            return body.name();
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
}
