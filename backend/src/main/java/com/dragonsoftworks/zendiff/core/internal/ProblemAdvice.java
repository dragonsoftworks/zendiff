package com.dragonsoftworks.zendiff.core.internal;

import com.dragonsoftworks.zendiff.core.AppException;
import com.dragonsoftworks.zendiff.core.Throttled;

import lombok.extern.slf4j.Slf4j;

import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.data.core.PropertyReferenceException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;

/**
 * The one error advice (spring.md section 3): every error leaves as a ProblemDetail with a code.
 */
@Slf4j
@RestControllerAdvice
class ProblemAdvice extends ResponseEntityExceptionHandler {

    @ExceptionHandler(AppException.class)
    ProblemDetail handleApp(AppException e) {
        if (e.getStatus().value() >= 500) {
            // type and cause only: the message and properties may carry user text
            log.warn(
                    "{} answered {} ({})",
                    e.getClass().getSimpleName(),
                    e.getStatus().value(),
                    e.getCode(),
                    e.getCause());
        }
        var detail =
                e.getStatus().is5xxServerError()
                        ? serverErrorDetail(e.getStatus())
                        : e.getMessage();
        var problem = Problems.of(e.getStatus(), e.getCode(), detail);
        e.getProperties().forEach(problem::setProperty);
        if (e.getField() != null) {
            problem.setProperty(
                    Problems.ERRORS,
                    List.of(
                            Map.of(
                                    "field", e.getField(),
                                    "code", e.getCode(),
                                    "message", Objects.toString(e.getMessage(), ""))));
        }
        return problem;
    }

    /** Fixed generic detail for 5xx responses; never expose exception messages. */
    private static String serverErrorDetail(HttpStatus status) {
        return switch (status) {
            case BAD_GATEWAY -> "Service unavailable";
            case SERVICE_UNAVAILABLE -> "Too many requests";
            default -> "Unexpected error";
        };
    }

    /** Last resort: every response has a code, never the message; the log keeps the stack trace. */
    @ExceptionHandler(Exception.class)
    ProblemDetail handleUnexpected(Exception e) {
        log.error("Unhandled {}", e.getClass().getName(), e);
        return Problems.of(HttpStatus.INTERNAL_SERVER_ERROR, "http.500", "Unexpected error");
    }

    @ExceptionHandler(Throttled.class)
    ResponseEntity<ProblemDetail> handleThrottled(Throttled e) {
        return ResponseEntity.status(e.getStatus())
                .header(HttpHeaders.RETRY_AFTER, String.valueOf(retryAfterSeconds(e)))
                .body(handleApp(e));
    }

    /** Whole seconds, rounded up so a positive wait never reads as "retry now". */
    private static long retryAfterSeconds(Throttled e) {
        var wait = e.getRetryAfter();
        if (wait.isNegative()) {
            return 0;
        }
        return wait.toNanosPart() > 0 ? wait.toSeconds() + 1 : wait.toSeconds();
    }

    @Override
    protected ResponseEntity<Object> handleMaxUploadSizeExceededException(
            MaxUploadSizeExceededException ex,
            HttpHeaders headers,
            HttpStatusCode status,
            WebRequest request) {
        var problem =
                Problems.of(HttpStatus.CONTENT_TOO_LARGE, "upload.too-large", "Upload too large");
        return ResponseEntity.status(status).headers(headers).body(problem);
    }

    @ExceptionHandler(OptimisticLockingFailureException.class)
    ProblemDetail handleLostUpdate(OptimisticLockingFailureException e) {
        return Problems.of(HttpStatus.CONFLICT, "edit.conflict", "Changed by someone else");
    }

    @ExceptionHandler(PropertyReferenceException.class)
    ProblemDetail handleBadSort(PropertyReferenceException e) {
        return Problems.of(HttpStatus.BAD_REQUEST, "paging.bad-sort", "Invalid sort field");
    }

    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(
            MethodArgumentNotValidException ex,
            HttpHeaders headers,
            HttpStatusCode status,
            WebRequest request) {
        var problem = Problems.of(HttpStatus.BAD_REQUEST, "validation", "Invalid request");
        List<Map<String, String>> errors =
                ex.getBindingResult().getFieldErrors().stream()
                        .map(f ->
                                Map.of(
                                        "field", f.getField(),
                                        "code", fieldCode(f.getCode()),
                                        "message", Objects.toString(f.getDefaultMessage(), "")))
                        .toList();
        problem.setProperty(Problems.ERRORS, errors);
        return ResponseEntity.badRequest().headers(headers).body(problem);
    }

    /** {@code NotBlank} becomes {@code validation.not-blank} (the frontend's message id). */
    private static String fieldCode(String constraint) {
        if (constraint == null) {
            return "validation";
        }
        return "validation."
                + constraint.replaceAll("([a-z0-9])([A-Z])", "$1-$2").toLowerCase(Locale.ROOT);
    }

    @Override
    protected ResponseEntity<Object> createResponseEntity(
            Object body, HttpHeaders headers, HttpStatusCode statusCode, WebRequest request) {
        if (body instanceof ProblemDetail problem
                && (problem.getProperties() == null
                        || !problem.getProperties().containsKey(Problems.CODE))) {
            problem.setProperty(Problems.CODE, "http." + statusCode.value());
            problem.setProperty(Problems.ERRORS, List.of());
        }
        return super.createResponseEntity(body, headers, statusCode, request);
    }
}
