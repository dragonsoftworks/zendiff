package com.dragonsoftworks.zendiff.review.web;

import static com.dragonsoftworks.zendiff.core.internal.CoreWebSliceConfig.withToken;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.dragonsoftworks.zendiff.core.internal.CoreWebSliceConfig;
import com.dragonsoftworks.zendiff.review.CommentResponse;
import com.dragonsoftworks.zendiff.review.CommentThreadResponse;
import com.dragonsoftworks.zendiff.review.DraftResponse;
import com.dragonsoftworks.zendiff.review.FileContentKind;
import com.dragonsoftworks.zendiff.review.FileContentResponse;
import com.dragonsoftworks.zendiff.review.FileContentService;
import com.dragonsoftworks.zendiff.review.NewThreadRequest;
import com.dragonsoftworks.zendiff.review.ReplyRequest;
import com.dragonsoftworks.zendiff.review.ReviewActionService;
import com.dragonsoftworks.zendiff.review.ReviewForbidden;
import com.dragonsoftworks.zendiff.review.ReviewInvalid;
import com.dragonsoftworks.zendiff.review.ReviewNotFound;
import com.dragonsoftworks.zendiff.review.ReviewNotesService;
import com.dragonsoftworks.zendiff.review.ReviewService;
import com.dragonsoftworks.zendiff.review.ViewedRequest;
import com.dragonsoftworks.zendiff.shared.provider.AnchorKind;
import com.dragonsoftworks.zendiff.shared.provider.Identity;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestRef;
import com.dragonsoftworks.zendiff.shared.provider.ReviewDecision;
import com.dragonsoftworks.zendiff.shared.provider.Side;
import com.dragonsoftworks.zendiff.shared.provider.ThreadAnchor;
import com.dragonsoftworks.zendiff.shared.provider.ThreadStatus;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

import java.time.Instant;
import java.util.List;

/** The review endpoints: routing, status codes, validation and error mapping; services mocked. */
@WebMvcTest(ReviewController.class)
@Import(CoreWebSliceConfig.class)
class ReviewControllerWebTest {

    private static final String BASE = "/api/review/repositories/repo-1/pull-requests/7";
    private static final PullRequestRef REF = new PullRequestRef("repo-1", 7);
    private static final Instant T0 = Instant.parse("2026-12-20T10:00:00Z");

    @Autowired private MockMvcTester mvc;
    @MockitoBean private ReviewService review;
    @MockitoBean private ReviewActionService actions;
    @MockitoBean private FileContentService contents;
    @MockitoBean private ReviewNotesService notes;

    private static CommentResponse comment(String parentId, String body) {
        return new CommentResponse(
                "c2", parentId, new Identity("u1", "Ann", false), body, T0, T0, false);
    }

    @Test
    void getAsksTheServiceForTheReviewOfThePathReference() {
        assertThat(withToken(mvc.get().uri(BASE))).hasStatusOk();
        verify(review).review(REF);
    }

    @Test
    void contentPassesTheQueryParametersOn() {
        when(contents.content(REF, "src/a.ts", "ABC1", "head1", false))
                .thenReturn(new FileContentResponse(FileContentKind.TEXT, "x\n", 2, 1));

        assertThat(
                        withToken(
                                mvc.get()
                                        .uri(
                                                BASE
                                                        + "/content?path=src/a.ts&objectId=ABC1&commit=head1")))
                .hasStatusOk()
                .bodyText()
                .contains("\"kind\":\"TEXT\"")
                .contains("\"text\":\"x\\n\"")
                .contains("\"sizeBytes\":2")
                .contains("\"lineCount\":1");
    }

    @Test
    void contentTakesTheFullFlagAndAnOptionalObjectId() {
        when(contents.content(REF, "a.txt", null, "c", true))
                .thenReturn(new FileContentResponse(FileContentKind.TEXT, "y", 1, 1));

        assertThat(withToken(mvc.get().uri(BASE + "/content?path=a.txt&commit=c&full=true")))
                .hasStatusOk();
        verify(contents).content(REF, "a.txt", null, "c", true);
    }

    @Test
    void contentWithoutCommitIs400() {
        assertThat(withToken(mvc.get().uri(BASE + "/content?path=a")))
                .hasStatus(HttpStatus.BAD_REQUEST);
        verifyNoInteractions(contents);
    }

    @Test
    void postThreadReturns201WithTheThread() {
        NewThreadRequest request =
                new NewThreadRequest(
                        AnchorKind.LINE, "src/a.ts", Side.RIGHT, 3, 4, "r1", "9", "Why?");
        when(actions.createThread(REF, request))
                .thenReturn(
                        new CommentThreadResponse(
                                "t1",
                                new ThreadAnchor(AnchorKind.LINE, "src/a.ts", Side.RIGHT, 3, 4),
                                "r1",
                                ThreadStatus.OPEN,
                                true,
                                List.of(comment(null, "Why?")),
                                T0));
        String body =
                "{\"kind\":\"LINE\",\"path\":\"src/a.ts\",\"side\":\"RIGHT\",\"startLine\":3,"
                    + "\"endLine\":4,\"revisionId\":\"r1\",\"trackingId\":\"9\",\"body\":\"Why?\"}";

        assertThat(
                        withToken(
                                mvc.post()
                                        .uri(BASE + "/threads")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(body)))
                .hasStatus(HttpStatus.CREATED)
                .bodyText()
                .contains("\"status\":\"OPEN\"")
                .contains("\"body\":\"Why?\"");
    }

    @Test
    void postThreadWithBlankBodyIs400() {
        assertThat(
                        withToken(
                                mvc.post()
                                        .uri(BASE + "/threads")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"kind\":\"PULL_REQUEST\",\"body\":\" \"}")))
                .hasStatus(HttpStatus.BAD_REQUEST)
                .bodyText()
                .contains("validation.not-blank");
        verifyNoInteractions(actions);
    }

    @Test
    void anInvalidAnchorFromTheServiceIs422() {
        when(actions.createThread(eq(REF), any()))
                .thenThrow(new ReviewInvalid("review.invalid-anchor", "Bad anchor", "anchor"));

        assertThat(
                        withToken(
                                mvc.post()
                                        .uri(BASE + "/threads")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(
                                                "{\"kind\":\"LINE\",\"path\":\"a\",\"body\":\"x\"}")))
                .hasStatus(HttpStatus.UNPROCESSABLE_CONTENT)
                .bodyText()
                .contains("\"code\":\"review.invalid-anchor\"");
    }

    @Test
    void aRefusedWriteIs403WithTheScopeAndTokenPage() {
        when(actions.createThread(eq(REF), any()))
                .thenThrow(
                        new ReviewForbidden(
                                "review.forbidden",
                                "The token lacks a scope",
                                List.of("vso.code_write"),
                                "https://dev.azure.com/acme/_usersSettings/tokens"));

        assertThat(
                        withToken(
                                mvc.post()
                                        .uri(BASE + "/threads")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"kind\":\"PULL_REQUEST\",\"body\":\"hi\"}")))
                .hasStatus(HttpStatus.FORBIDDEN)
                .bodyText()
                .contains("\"code\":\"review.forbidden\"")
                .contains("requiredScopes");
    }

    @Test
    void replyReturns201() {
        when(actions.reply(REF, "t1", new ReplyRequest("c1", "Done")))
                .thenReturn(comment("c1", "Done"));

        assertThat(
                        withToken(
                                mvc.post()
                                        .uri(BASE + "/threads/t1/comments")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"parentId\":\"c1\",\"body\":\"Done\"}")))
                .hasStatus(HttpStatus.CREATED)
                .bodyText()
                .contains("\"parentId\":\"c1\"")
                .contains("\"body\":\"Done\"");
    }

    @Test
    void patchThreadStatusReturns204() {
        assertThat(
                        withToken(
                                mvc.patch()
                                        .uri(BASE + "/threads/t1")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"status\":\"RESOLVED\"}")))
                .hasStatus(HttpStatus.NO_CONTENT);
        verify(actions).setThreadStatus(REF, "t1", ThreadStatus.RESOLVED);
    }

    @Test
    void putDecisionReturns204() {
        assertThat(
                        withToken(
                                mvc.put()
                                        .uri(BASE + "/decision")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"decision\":\"APPROVE\"}")))
                .hasStatus(HttpStatus.NO_CONTENT);
        verify(actions).setDecision(REF, ReviewDecision.APPROVE);
    }

    @Test
    void putViewedReturns204AndPassesTheMarkOn() {
        assertThat(
                        withToken(
                                mvc.put()
                                        .uri(BASE + "/viewed")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(
                                                "{\"path\":\"src/a.ts\",\"objectId\":\"AbC\",\"viewed\":true}")))
                .hasStatus(HttpStatus.NO_CONTENT);
        verify(notes).setViewed(REF, new ViewedRequest("src/a.ts", "AbC", true));
    }

    @Test
    void putViewedWithoutFlagIs400() {
        assertThat(
                        withToken(
                                mvc.put()
                                        .uri(BASE + "/viewed")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"path\":\"a\",\"objectId\":\"b\"}")))
                .hasStatus(HttpStatus.BAD_REQUEST);
        verifyNoInteractions(notes);
    }

    @Test
    void getDraftsListsThem() {
        when(notes.drafts(REF)).thenReturn(List.of(new DraftResponse("pr", "wip", T0)));

        assertThat(withToken(mvc.get().uri(BASE + "/drafts")))
                .hasStatusOk()
                .bodyText()
                .contains(
                        "[{\"key\":\"pr\",\"body\":\"wip\",\"updatedAt\":\"2026-12-20T10:00:00Z\"}]");
    }

    @Test
    void putDraftDecodesTheKeyAndPassesABlankBodyOn() {
        assertThat(
                        withToken(
                                mvc.put()
                                        .uri(BASE + "/drafts?key={key}", "file:src/a.ts:RIGHT:3")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"body\":\"  \"}")))
                .hasStatus(HttpStatus.NO_CONTENT);
        verify(notes).saveDraft(REF, "file:src/a.ts:RIGHT:3", "  ");
    }

    @Test
    void putDraftWithBlankOrOversizedKeyIs400() {
        assertThat(
                        withToken(
                                mvc.put()
                                        .uri(BASE + "/drafts?key={key}", "   ")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"body\":\"x\"}")))
                .hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(
                        withToken(
                                mvc.put()
                                        .uri(BASE + "/drafts?key={key}", "a".repeat(4097))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"body\":\"x\"}")))
                .hasStatus(HttpStatus.BAD_REQUEST);
        verifyNoInteractions(notes);
    }

    @Test
    void anInvalidDraftKeyFromTheServiceIs422() {
        org.mockito.Mockito.doThrow(new ReviewInvalid("review.invalid-draft-key", "Bad key", "key"))
                .when(notes)
                .saveDraft(REF, "other", "x");

        assertThat(
                        withToken(
                                mvc.put()
                                        .uri(BASE + "/drafts?key=other")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"body\":\"x\"}")))
                .hasStatus(HttpStatus.UNPROCESSABLE_CONTENT)
                .bodyText()
                .contains("\"code\":\"review.invalid-draft-key\"");
    }

    @Test
    void aMissingActiveConnectionIs404() {
        when(review.review(REF)).thenThrow(new ReviewNotFound("No active connection"));

        assertThat(withToken(mvc.get().uri(BASE)))
                .hasStatus(HttpStatus.NOT_FOUND)
                .bodyText()
                .contains("\"code\":\"review.not-found\"");
        verify(actions, never()).setDecision(any(), any());
    }
}
