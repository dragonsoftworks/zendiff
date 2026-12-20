package com.dragonsoftworks.zendiff.review.internal;

import static org.assertj.core.api.Assertions.assertThat;

import com.dragonsoftworks.zendiff.review.PullRequestResponse;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;

import org.junit.jupiter.api.Test;

import java.time.Instant;

class PullRequestMapperTest {

    private final PullRequestMapper mapper = new PullRequestMapperImpl();

    @Test
    void mapsEveryFieldAndTheMineFlag() {
        Instant created = Instant.parse("2026-12-10T09:15:30Z");
        PullRequestSummary summary =
                new PullRequestSummary(
                        7,
                        "Fix",
                        true,
                        "repo",
                        "Ann",
                        "u-1",
                        "feat",
                        "main",
                        created,
                        "https://x/7");

        PullRequestResponse response = mapper.toResponse(summary, true);

        assertThat(response)
                .isEqualTo(
                        new PullRequestResponse(
                                7,
                                "Fix",
                                true,
                                "repo",
                                "Ann",
                                "feat",
                                "main",
                                created,
                                true,
                                "https://x/7"));
    }
}
