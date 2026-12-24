package com.dragonsoftworks.zendiff.core.internal;

import static org.assertj.core.api.Assertions.assertThat;

import com.dragonsoftworks.zendiff.core.internal.ProblemAdviceTest.Named;
import com.dragonsoftworks.zendiff.core.internal.ProblemAdviceTest.Thrower;

import org.assertj.core.api.InstanceOfAssertFactories;
import org.junit.jupiter.api.Test;
import org.springframework.core.MethodParameter;
import org.springframework.data.core.PropertyReferenceException;
import org.springframework.data.core.TypeInformation;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.json.AbstractJsonContentAssert;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.validation.BeanPropertyBindingResult;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.request.ServletWebRequest;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

import java.util.List;
import java.util.Map;

/** Validation, HTTP-level, upload and paging error mapping in {@link ProblemAdvice}. */
class ProblemAdviceValidationTest {

    private final MockMvcTester mvc =
            MockMvcTester.of(
                    List.of(new Thrower(), new RequestErrors()),
                    b -> b.setControllerAdvice(new ProblemAdvice()).build());

    @Test
    void blankFieldGetsKebabValidationCode() {
        AbstractJsonContentAssert<?> body =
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
    void nullConstraintNameFallsBackToValidationCode() throws NoSuchMethodException {
        var binding = new BeanPropertyBindingResult(new Named(""), "named");
        binding.addError(new FieldError("named", "name", null, false, null, null, "bad"));
        var ex =
                new MethodArgumentNotValidException(
                        new MethodParameter(
                                Thrower.class.getDeclaredMethod("validated", Named.class), 0),
                        binding);

        ResponseEntity<Object> response =
                new ProblemAdvice()
                        .handleMethodArgumentNotValid(
                                ex,
                                new HttpHeaders(),
                                HttpStatus.BAD_REQUEST,
                                new ServletWebRequest(new MockHttpServletRequest()));

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody())
                .asInstanceOf(InstanceOfAssertFactories.type(ProblemDetail.class))
                .extracting(ProblemDetail::getProperties)
                .asInstanceOf(InstanceOfAssertFactories.map(String.class, Object.class))
                .containsEntry("code", "validation")
                .containsEntry(
                        "errors",
                        List.of(Map.of("field", "name", "code", "validation", "message", "bad")));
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
        AbstractJsonContentAssert<?> body =
                assertThat(mvc.get().uri("/bad-sort")).hasStatus(HttpStatus.BAD_REQUEST).bodyJson();
        body.extractingPath("$.code").isEqualTo("paging.bad-sort");
        body.extractingPath("$.detail").isEqualTo("Invalid sort field");
    }

    @RestController
    static class RequestErrors {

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
}
