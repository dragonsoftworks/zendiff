package com.dragonsoftworks.zendiff.review.web;

import static com.dragonsoftworks.zendiff.core.internal.CoreWebSliceConfig.LAUNCH_TOKEN_HEADER;
import static com.dragonsoftworks.zendiff.core.internal.CoreWebSliceConfig.withToken;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.dragonsoftworks.zendiff.core.internal.CoreWebSliceConfig;
import com.dragonsoftworks.zendiff.review.PullRequestResponse;
import com.dragonsoftworks.zendiff.review.ReviewForbidden;
import com.dragonsoftworks.zendiff.review.ReviewNotFound;
import com.dragonsoftworks.zendiff.review.ReviewService;
import com.dragonsoftworks.zendiff.review.ReviewThrottled;
import com.dragonsoftworks.zendiff.review.ReviewUnavailable;
import com.dragonsoftworks.zendiff.shared.provider.Identity;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestState;
import com.dragonsoftworks.zendiff.shared.provider.ReviewDecision;
import com.dragonsoftworks.zendiff.shared.provider.Reviewer;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

/** HTTP-level behaviour: status codes, the problem shape, headers and the launch-token lock. */
@WebMvcTest(PullRequestController.class)
@Import(CoreWebSliceConfig.class)
class PullRequestWebTest {

    private static final String PATH = "/api/review/pull-requests";

    @Autowired private MockMvcTester mvc;
    @MockitoBean private ReviewService review;

    @Test
    void returnsOpenPullRequestsWithoutSecret() {
        when(review.openPullRequests())
                .thenReturn(
                        List.of(
                                new PullRequestResponse(
                                        7L,
                                        "Add PR inbox",
                                        true,
                                        PullRequestState.OPEN,
                                        "repo-1",
                                        "web",
                                        new Identity("u-1", "Alex", false),
                                        List.of(
                                                new Reviewer(
                                                        new Identity("t-1", "Web Team", true),
                                                        null,
                                                        ReviewDecision.APPROVE_WITH_SUGGESTIONS)),
                                        "feat/inbox",
                                        "main",
                                        Instant.parse("2026-12-10T09:15:30Z"),
                                        Instant.parse("2026-12-11T08:00:00Z"),
                                        4,
                                        true,
                                        ReviewDecision.APPROVE,
                                        false,
                                        "https://dev.azure.com/acme/Web/_git/web/pullrequest/7")));

        assertThat(withToken(mvc.get().uri(PATH)))
                .hasStatusOk()
                .bodyText()
                .contains("\"id\":7")
                .contains("\"title\":\"Add PR inbox\"")
                .contains("\"draft\":true")
                .contains("\"repo\":\"web\"")
                .contains("\"state\":\"OPEN\"")
                .contains("\"repositoryId\":\"repo-1\"")
                .contains("\"author\":{\"id\":\"u-1\",\"displayName\":\"Alex\",\"isGroup\":false}")
                .contains(
                        "\"reviewers\":[{\"identity\":{\"id\":\"t-1\",\"displayName\":"
                                + "\"Web Team\",\"isGroup\":true},"
                                + "\"decision\":\"APPROVE_WITH_SUGGESTIONS\"}]")
                .contains("\"updatedAt\":\"2026-12-11T08:00:00Z\"")
                .contains("\"commentCount\":4")
                .contains("\"source\":\"feat/inbox\"")
                .contains("\"target\":\"main\"")
                .contains("\"createdAt\":\"2026-12-10T09:15:30Z\"")
                .contains("\"mine\":true")
                .contains("\"myDecision\":\"APPROVE\"")
                .contains("\"url\":\"https://dev.azure.com/acme/Web/_git/web/pullrequest/7\"")
                .doesNotContain("pat-123");
    }

    @Test
    void notFoundReturns404ReviewNotFound() {
        when(review.openPullRequests()).thenThrow(new ReviewNotFound("No active connection"));

        assertThat(withToken(mvc.get().uri(PATH)))
                .hasStatus(HttpStatus.NOT_FOUND)
                .bodyText()
                .contains("\"code\":\"review.not-found\"");
    }

    @Test
    void unauthorizedReturns403ReviewUnauthorized() {
        when(review.openPullRequests())
                .thenThrow(new ReviewForbidden("review.unauthorized", "The token was rejected"));

        assertThat(withToken(mvc.get().uri(PATH)))
                .hasStatus(HttpStatus.FORBIDDEN)
                .bodyText()
                .contains("\"code\":\"review.unauthorized\"");
    }

    @Test
    void forbiddenReturns403ReviewForbidden() {
        when(review.openPullRequests())
                .thenThrow(
                        new ReviewForbidden(
                                "review.forbidden",
                                "The token lacks a scope",
                                List.of("Code (Read & Write)"),
                                "https://dev.azure.com/acme/_usersSettings/tokens"));

        assertThat(withToken(mvc.get().uri(PATH)))
                .hasStatus(HttpStatus.FORBIDDEN)
                .bodyText()
                .contains("\"code\":\"review.forbidden\"")
                .contains("\"requiredScopes\":[\"Code (Read & Write)\"]")
                .contains("\"tokenPageUrl\":\"https://dev.azure.com/acme/_usersSettings/tokens\"");
    }

    @Test
    void throttledReturns503WithRetryAfterHeader() {
        when(review.openPullRequests()).thenThrow(new ReviewThrottled(Duration.ofSeconds(25)));

        assertThat(withToken(mvc.get().uri(PATH)))
                .hasStatus(HttpStatus.SERVICE_UNAVAILABLE)
                .hasHeader("Retry-After", "25")
                .bodyText()
                .contains("\"code\":\"review.throttled\"");
    }

    @Test
    void unavailableReturns502ReviewUnavailable() {
        when(review.openPullRequests()).thenThrow(new ReviewUnavailable("Server unreachable"));

        assertThat(withToken(mvc.get().uri(PATH)))
                .hasStatus(HttpStatus.BAD_GATEWAY)
                .bodyText()
                .contains("\"code\":\"review.unavailable\"");
    }

    @Test
    void missingLaunchTokenReturns401WithoutSession() {
        assertThat(mvc.get().uri(PATH))
                .hasStatus(HttpStatus.UNAUTHORIZED)
                .doesNotContainHeader("Set-Cookie")
                .bodyText()
                .contains("\"code\":\"auth.unauthenticated\"");
        verifyNoInteractions(review);
    }

    @Test
    void wrongLaunchTokenReturns401WithoutSession() {
        assertThat(mvc.get().uri(PATH).header(LAUNCH_TOKEN_HEADER, "wrong"))
                .hasStatus(HttpStatus.UNAUTHORIZED)
                .doesNotContainHeader("Set-Cookie")
                .bodyText()
                .contains("\"code\":\"auth.unauthenticated\"");
        verifyNoInteractions(review);
    }
}
