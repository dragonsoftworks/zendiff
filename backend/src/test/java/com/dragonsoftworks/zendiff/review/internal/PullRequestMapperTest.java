package com.dragonsoftworks.zendiff.review.internal;

import static org.assertj.core.api.Assertions.assertThat;

import com.dragonsoftworks.zendiff.review.PullRequestResponse;
import com.dragonsoftworks.zendiff.shared.provider.Identity;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestState;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;
import com.dragonsoftworks.zendiff.shared.provider.ReviewDecision;
import com.dragonsoftworks.zendiff.shared.provider.Reviewer;

import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.List;

class PullRequestMapperTest {

    private final PullRequestMapper mapper = new PullRequestMapperImpl();

    @Test
    void mapsEveryFieldAndTheMineFlag() {
        Instant created = Instant.parse("2026-12-10T09:15:30Z");
        Instant updated = Instant.parse("2026-12-12T11:00:00Z");
        Identity author = new Identity("u-1", "Ann", false);
        List<Reviewer> reviewers =
                List.of(
                        new Reviewer(
                                new Identity("u-2", "Bo", false), false, ReviewDecision.REJECT));
        PullRequestSummary summary =
                new PullRequestSummary(
                        7,
                        "Fix",
                        true,
                        PullRequestState.OPEN,
                        "r-1",
                        "repo",
                        author,
                        reviewers,
                        "feat",
                        "main",
                        created,
                        updated,
                        5,
                        "https://x/7");

        PullRequestResponse response =
                mapper.toResponse(summary, true, ReviewDecision.APPROVE, true);

        assertThat(response)
                .isEqualTo(
                        new PullRequestResponse(
                                7,
                                "Fix",
                                true,
                                PullRequestState.OPEN,
                                "r-1",
                                "repo",
                                author,
                                reviewers,
                                "feat",
                                "main",
                                created,
                                updated,
                                5,
                                true,
                                ReviewDecision.APPROVE,
                                true,
                                "https://x/7"));
    }
}
