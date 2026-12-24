package com.dragonsoftworks.zendiff;

import static com.dragonsoftworks.zendiff.core.CoreWebSliceConfig.withToken;

import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

import java.io.UncheckedIOException;
import java.io.UnsupportedEncodingException;

/** Sends a request with the launch token and records what the controller answered. */
public final class RecordedExchange {

    private RecordedExchange() {}

    public static void record(String name, MockMvcTester.MockMvcRequestBuilder request) {
        MockHttpServletResponse response = withToken(request).exchange().getResponse();
        try {
            DswRecorded.record(name, response.getStatus(), response.getContentAsString());
        } catch (UnsupportedEncodingException e) {
            throw new UncheckedIOException(e);
        }
    }
}
