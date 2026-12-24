package com.dragonsoftworks.zendiff.azuredevops.internal;

import com.dragonsoftworks.zendiff.core.Unavailable;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import org.jspecify.annotations.Nullable;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.client.ClientHttpRequestInterceptor;
import org.springframework.http.client.ClientHttpResponse;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.http.HttpClient;
import java.time.Duration;

/**
 * Transport settings of the Azure DevOps HTTP service group: JDK client with timeouts and redirects
 * off, a response size cap (interceptor) and status mapping ({@code defaultStatusHandler}).
 */
@Slf4j
final class AzureDevOpsTransport {

    static final String GROUP = "azuredevops";
    static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(10);
    static final Duration READ_TIMEOUT = Duration.ofSeconds(30);

    static final int MAX_MESSAGE_CHARS = 300;

    private static final int MAX_ERROR_BODY_BYTES = 8 * 1024;

    private AzureDevOpsTransport() {}

    static void configure(RestClient.Builder builder, JsonMapper json) {
        HttpClient httpClient = // NOPMD: owned by JdkClientHttpRequestFactory for the app lifetime
                HttpClient.newBuilder()
                        .connectTimeout(CONNECT_TIMEOUT)
                        // Redirects on API calls lead to sign-in pages; never forward Basic auth.
                        .followRedirects(HttpClient.Redirect.NEVER)
                        .build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(httpClient);
        factory.setReadTimeout(READ_TIMEOUT);
        builder.requestFactory(factory)
                .requestInterceptor(sizeCap())
                .defaultStatusHandler(
                        AzureDevOpsTransport::isFailure,
                        (request, response) -> {
                            throw new StatusFailure(
                                    response.getStatusCode().value(),
                                    response.getHeaders().getFirst(HttpHeaders.RETRY_AFTER),
                                    errorMessage(response, json));
                        });
    }

    private static @Nullable String errorMessage(ClientHttpResponse response, JsonMapper json) {
        try (InputStream in = response.getBody()) {
            return errorMessage(in, json);
        } catch (IOException e) {
            log.debug("Azure DevOps error body was unreadable: {}", e.toString());
            return null;
        }
    }

    /**
     * The {@code message} of an Azure DevOps error body, capped; null when absent or not JSON (the
     * parse failure is logged at trace, the body never).
     */
    static @Nullable String errorMessage(InputStream body, JsonMapper json) throws IOException {
        byte[] head = body.readNBytes(MAX_ERROR_BODY_BYTES);
        try {
            JsonNode message = json.readTree(head).path("message");
            return message.isString() ? cap(message.asString()) : null;
        } catch (JacksonException e) {
            log.trace("Azure DevOps error body was not JSON", e);
            return null;
        }
    }

    private static String cap(String value) {
        return value.length() <= MAX_MESSAGE_CHARS ? value : value.substring(0, MAX_MESSAGE_CHARS);
    }

    private static boolean isFailure(HttpStatusCode status) {
        return !status.is2xxSuccessful()
                || status.value() == HttpStatus.NON_AUTHORITATIVE_INFORMATION.value();
    }

    private static ClientHttpRequestInterceptor sizeCap() {
        return (request, body, execution) -> {
            ClientHttpResponse response = execution.execute(request, body);
            Object attribute = request.getAttributes().get(AzureDevOpsApi.MAX_BODY_BYTES);
            if (!(attribute instanceof Integer limit)) {
                return response;
            }
            if (response.getStatusCode().is2xxSuccessful()
                    && response.getHeaders().getContentLength() > limit) {
                response.close();
                throw new IOException("response body exceeds " + limit + " bytes");
            }
            return new CappedResponse(response, limit);
        };
    }

    /** A non-success status; carries what classification needs, never the body. */
    static final class StatusFailure extends Unavailable {

        private final int status;
        private final @Nullable String retryAfter;
        private final @Nullable String message;

        StatusFailure(int status, @Nullable String retryAfter) {
            this(status, retryAfter, null);
        }

        StatusFailure(int status, @Nullable String retryAfter, @Nullable String message) {
            super("review.unavailable", "http " + status);
            this.status = status;
            this.retryAfter = retryAfter;
            this.message = message;
        }

        /** The Azure DevOps error message, at most 300 characters; for logs only. */
        @Nullable String message() {
            return message;
        }

        int status() {
            return status;
        }

        @Nullable String retryAfter() {
            return retryAfter;
        }
    }

    @RequiredArgsConstructor
    private static final class CappedResponse implements ClientHttpResponse {

        private final ClientHttpResponse delegate;
        private final int limit;

        @Override
        public HttpStatusCode getStatusCode() throws IOException {
            return delegate.getStatusCode();
        }

        @Override
        public String getStatusText() throws IOException {
            return delegate.getStatusText();
        }

        @Override
        public HttpHeaders getHeaders() {
            return delegate.getHeaders();
        }

        @Override
        public InputStream getBody() throws IOException {
            return new CappedStream(delegate.getBody(), limit);
        }

        @Override
        public void close() {
            delegate.close();
        }
    }

    /** Fails with an {@link IOException} once more than {@code limit} bytes are read. */
    private static final class CappedStream extends FilterInputStream {

        private final int limit;
        private long count;

        CappedStream(InputStream in, int limit) {
            super(in);
            this.limit = limit;
        }

        @Override
        public int read() throws IOException {
            int b = super.read();
            if (b >= 0) {
                add(1);
            }
            return b;
        }

        @Override
        public int read(byte[] buffer, int offset, int length) throws IOException {
            int n = super.read(buffer, offset, length);
            if (n > 0) {
                add(n);
            }
            return n;
        }

        @Override
        public long skip(long n) throws IOException {
            long skipped = super.skip(n);
            add(skipped);
            return skipped;
        }

        private void add(long n) throws IOException {
            count += n;
            if (count > limit) {
                throw new IOException("response body exceeds " + limit + " bytes");
            }
        }
    }
}
