package com.dragonsoftworks.zendiff.review.web;

import static com.dragonsoftworks.zendiff.RecordedExchange.record;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import com.dragonsoftworks.zendiff.DswRecorded;
import com.dragonsoftworks.zendiff.core.CoreWebSliceConfig;
import com.dragonsoftworks.zendiff.review.CommentResponse;
import com.dragonsoftworks.zendiff.review.CommentThreadResponse;
import com.dragonsoftworks.zendiff.review.DraftResponse;
import com.dragonsoftworks.zendiff.review.FileContentKind;
import com.dragonsoftworks.zendiff.review.FileContentResponse;
import com.dragonsoftworks.zendiff.review.FileContentService;
import com.dragonsoftworks.zendiff.review.PullRequestResponse;
import com.dragonsoftworks.zendiff.review.ReviewActionService;
import com.dragonsoftworks.zendiff.review.ReviewNotFound;
import com.dragonsoftworks.zendiff.review.ReviewNotesService;
import com.dragonsoftworks.zendiff.review.ReviewService;
import com.dragonsoftworks.zendiff.shared.provider.AnchorKind;
import com.dragonsoftworks.zendiff.shared.provider.Identity;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestState;
import com.dragonsoftworks.zendiff.shared.provider.ReviewDecision;
import com.dragonsoftworks.zendiff.shared.provider.Reviewer;
import com.dragonsoftworks.zendiff.shared.provider.Side;
import com.dragonsoftworks.zendiff.shared.provider.ThreadAnchor;
import com.dragonsoftworks.zendiff.shared.provider.ThreadStatus;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

import java.time.Instant;
import java.util.List;

/**
 * Records the review responses the frontend specs load; reviewGet comes from ReviewEndToEndTest.
 * The names below are the {@link DswRecorded} recordings.
 */
@WebMvcTest({ReviewController.class, PullRequestController.class})
@Import(CoreWebSliceConfig.class)
class ReviewRecordingTest {

    private static final String BASE = "/api/review/repositories/repo-1/pull-requests/7";
    private static final Instant T0 = Instant.parse("2026-12-20T10:00:00Z");
    private static final Identity ALEX = new Identity("u-1", "Alex", false);

    @Autowired private MockMvcTester mvc;
    @MockitoBean private ReviewService review;
    @MockitoBean private ReviewActionService actions;
    @MockitoBean private FileContentService contents;
    @MockitoBean private ReviewNotesService notes;

    @Test
    void readResponses() {
        when(review.openPullRequests())
                .thenReturn(
                        List.of(
                                new PullRequestResponse(
                                        7L,
                                        "Add PR inbox",
                                        false,
                                        PullRequestState.OPEN,
                                        "repo-1",
                                        "web",
                                        ALEX,
                                        List.of(new Reviewer(ALEX, true, ReviewDecision.APPROVE)),
                                        "feat/inbox",
                                        "main",
                                        T0,
                                        T0,
                                        4,
                                        true,
                                        ReviewDecision.APPROVE,
                                        false,
                                        "https://dev.azure.com/acme/Web/_git/web/pullrequest/7")));
        when(contents.content(any(), any(), any(), any(), org.mockito.ArgumentMatchers.eq(false)))
                .thenReturn(new FileContentResponse(FileContentKind.TEXT, "const a = 1;\n", 13, 1));
        when(notes.drafts(any())).thenReturn(List.of(new DraftResponse("pr", "later", T0)));

        record("reviewList", mvc.get().uri("/api/review/pull-requests"));
        record("reviewContent", mvc.get().uri(BASE + "/content?path=a.ts&commit=c1"));
        record("reviewDrafts", mvc.get().uri(BASE + "/drafts"));
    }

    @Test
    void threadResponses() {
        CommentResponse comment = new CommentResponse("c1", null, ALEX, "Hi", T0, T0, false);
        when(actions.createThread(any(), any()))
                .thenReturn(
                        new CommentThreadResponse(
                                "t1",
                                new ThreadAnchor(AnchorKind.LINE, "a.ts", Side.RIGHT, 1, 1),
                                "2",
                                ThreadStatus.OPEN,
                                true,
                                List.of(comment),
                                T0));
        when(actions.reply(any(), any(), any())).thenReturn(comment);

        record(
                "reviewCreateThread",
                json(
                        mvc.post().uri(BASE + "/threads"),
                        "{\"kind\":\"PULL_REQUEST\",\"body\":\"Hi\"}"));
        record(
                "reviewReply",
                json(mvc.post().uri(BASE + "/threads/t1/comments"), "{\"body\":\"Hi\"}"));
    }

    @Test
    void writesOnAMissingPullRequest() {
        var missing = new ReviewNotFound("The pull request no longer exists");
        org.mockito.Mockito.doThrow(missing).when(actions).setDecision(any(), any());
        org.mockito.Mockito.doThrow(missing).when(actions).setThreadStatus(any(), any(), any());
        org.mockito.Mockito.doThrow(missing).when(notes).saveDraft(any(), any(), any());
        org.mockito.Mockito.doThrow(missing).when(notes).setViewed(any(), any());

        record(
                "reviewSetDecision",
                json(mvc.put().uri(BASE + "/decision"), "{\"decision\":\"APPROVE\"}"));
        record(
                "reviewSetThreadStatus",
                json(mvc.patch().uri(BASE + "/threads/t1"), "{\"status\":\"RESOLVED\"}"));
        record("reviewSaveDraft", json(mvc.put().uri(BASE + "/drafts?key=pr"), "{\"body\":\"x\"}"));
        record(
                "reviewSetViewed",
                json(
                        mvc.put().uri(BASE + "/viewed"),
                        "{\"path\":\"a.ts\",\"objectId\":\"abc\",\"viewed\":true}"));
    }

    private static MockMvcTester.MockMvcRequestBuilder json(
            MockMvcTester.MockMvcRequestBuilder request, String body) {
        return request.contentType(MediaType.APPLICATION_JSON).content(body);
    }
}
