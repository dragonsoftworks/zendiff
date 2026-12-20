package com.dragonsoftworks.zendiff.review.web;

import static com.dragonsoftworks.zendiff.core.internal.CoreWebSliceConfig.withToken;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.dragonsoftworks.zendiff.connections.ActiveConnection;
import com.dragonsoftworks.zendiff.connections.ActiveConnectionService;
import com.dragonsoftworks.zendiff.connections.FakeProvider;
import com.dragonsoftworks.zendiff.core.internal.CoreWebSliceConfig;
import com.dragonsoftworks.zendiff.review.DraftResponse;
import com.dragonsoftworks.zendiff.review.FileContentService;
import com.dragonsoftworks.zendiff.review.ReviewActionService;
import com.dragonsoftworks.zendiff.review.ReviewFixtures;
import com.dragonsoftworks.zendiff.review.ReviewNotesService;
import com.dragonsoftworks.zendiff.review.ReviewService;
import com.dragonsoftworks.zendiff.review.internal.ContentCache;
import com.dragonsoftworks.zendiff.review.internal.ProviderAccess;
import com.dragonsoftworks.zendiff.review.internal.PullRequestMapperImpl;
import com.dragonsoftworks.zendiff.review.internal.ReviewMapperImpl;
import com.dragonsoftworks.zendiff.review.internal.ReviewStateService;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestRef;
import com.dragonsoftworks.zendiff.shared.provider.ReviewDecision;
import com.dragonsoftworks.zendiff.shared.provider.RevisionChanges;
import com.dragonsoftworks.zendiff.shared.provider.ThreadStatus;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/** Every review endpoint over real services and the in-memory provider. */
@WebMvcTest(ReviewController.class)
@Import({CoreWebSliceConfig.class, ReviewControllerWebTest.Wiring.class})
class ReviewControllerWebTest {

    private static final String BASE = "/api/review/repositories/repo-1/pull-requests/7";
    private static final UUID CONNECTION = UUID.randomUUID();
    private static final PullRequestRef REF = new PullRequestRef("repo-1", 7);

    /** Real services around the fake provider; only the SQLite-backed state is mocked. */
    @TestConfiguration(proxyBeanMethods = false)
    static class Wiring {
        @Bean
        FakeProvider fakeProvider() {
            return new FakeProvider();
        }

        @Bean
        ProviderAccess providerAccess(FakeProvider provider, ActiveConnectionService active) {
            return new ProviderAccess(List.of(provider), active);
        }

        @Bean
        ReviewService reviewService(ProviderAccess access, ReviewStateService state) {
            return new ReviewService(
                    access, new PullRequestMapperImpl(), new ReviewMapperImpl(), state);
        }

        @Bean
        ReviewActionService reviewActionService(ProviderAccess access) {
            return new ReviewActionService(access, new ReviewMapperImpl());
        }

        @Bean
        FileContentService fileContentService(ProviderAccess access) {
            return new FileContentService(access, new ContentCache());
        }

        @Bean
        ReviewNotesService reviewNotesService(ProviderAccess access, ReviewStateService state) {
            return new ReviewNotesService(access, state);
        }
    }

    @Autowired private MockMvcTester mvc;
    @Autowired private FakeProvider provider;
    @MockitoBean private ActiveConnectionService connections;
    @MockitoBean private ReviewStateService state;

    @BeforeEach
    void active() {
        when(connections.active())
                .thenReturn(
                        Optional.of(
                                new ActiveConnection(
                                        CONNECTION,
                                        ProviderKind.AZURE_DEVOPS,
                                        new ConnectionTarget("https://dev.azure.com/acme", "Web"),
                                        "pat-123")));
        provider.detail.set(ReviewFixtures.detail());
        provider.failure.set(null);
        provider.revisionList.clear();
        provider.changesByRevision.clear();
        provider.threadList.clear();
        provider.statuses.clear();
        provider.decisions.clear();
        provider.contentCalls.set(0);
    }

    private static String json(String body) {
        return body;
    }

    @Test
    void getReturnsTheWholeReviewInOneResponse() {
        provider.revisionList.add(ReviewFixtures.revision(1));
        provider.changesByRevision.put(
                "r1",
                new RevisionChanges(
                        "r1", List.of(ReviewFixtures.modified("src/a.ts", "aaa", "bbb")), 0));
        provider.threadList.add(ReviewFixtures.lineThread("t1"));
        when(state.viewedObjectIds(CONNECTION, REF)).thenReturn(Map.of("src/a.ts", "bbb"));

        assertThat(withToken(mvc.get().uri(BASE)))
                .hasStatusOk()
                .bodyText()
                .contains("\"description\":\"Full **markdown** description\"")
                .contains("\"revisionId\":\"r1\"")
                .contains("\"files\":[{\"path\":\"src/a.ts\"")
                .contains("\"skippedFiles\":0")
                .contains("\"anchor\":{\"kind\":\"LINE\",\"path\":\"src/a.ts\",\"side\":\"RIGHT\"")
                .contains("\"viewed\":[\"src/a.ts\"]")
                .doesNotContain("pat-123");
    }

    @Test
    void contentReturnsTextAndServesTheSecondRequestFromTheCache() {
        provider.contents.put("abc1", "line1\nline2\n".getBytes(StandardCharsets.UTF_8));
        String uri = BASE + "/content?path=src/a.ts&objectId=ABC1&commit=head1";

        assertThat(withToken(mvc.get().uri(uri)))
                .hasStatusOk()
                .bodyText()
                .contains("\"kind\":\"TEXT\"")
                .contains("\"text\":\"line1\\nline2\\n\"")
                .contains("\"sizeBytes\":12")
                .contains("\"lineCount\":2");
        assertThat(withToken(mvc.get().uri(uri))).hasStatusOk();
        assertThat(provider.contentCalls).hasValue(1);
    }

    @Test
    void contentWithoutObjectIdIsFetchedByCommitAndPath() {
        provider.contents.put("head1:src/a.ts", "x".getBytes(StandardCharsets.UTF_8));

        assertThat(withToken(mvc.get().uri(BASE + "/content?path=src/a.ts&commit=head1")))
                .hasStatusOk()
                .bodyText()
                .contains("\"kind\":\"TEXT\"");
    }

    @Test
    void contentFlagsBinaryAndTooLargeAndFullLiftsTheLimit() {
        byte[] binary = new byte[10];
        provider.contents.put("bin", binary);
        byte[] big = new byte[1024 * 1024 + 1];
        Arrays.fill(big, (byte) 'a');
        provider.contents.put("big", big);

        assertThat(withToken(mvc.get().uri(BASE + "/content?path=data&objectId=bin&commit=c")))
                .hasStatusOk()
                .bodyText()
                .contains("\"kind\":\"BINARY\"")
                .doesNotContain("\"text\"");
        assertThat(withToken(mvc.get().uri(BASE + "/content?path=a.txt&objectId=big&commit=c")))
                .hasStatusOk()
                .bodyText()
                .contains("\"kind\":\"TOO_LARGE\"")
                .contains("\"sizeBytes\":1048577");
        assertThat(
                        withToken(
                                mvc.get()
                                        .uri(
                                                BASE
                                                        + "/content?path=a.txt&objectId=big&commit=c&full=true")))
                .hasStatusOk()
                .bodyText()
                .contains("\"kind\":\"TEXT\"");
    }

    @Test
    void contentWithoutCommitIs400() {
        assertThat(withToken(mvc.get().uri(BASE + "/content?path=a")))
                .hasStatus(HttpStatus.BAD_REQUEST);
    }

    @Test
    void postThreadReturns201WithTheThread() {
        String body =
                "{\"kind\":\"LINE\",\"path\":\"src/a.ts\",\"side\":\"RIGHT\",\"startLine\":3,"
                    + "\"endLine\":4,\"revisionId\":\"r1\",\"trackingId\":\"9\",\"body\":\"Why?\"}";

        assertThat(
                        withToken(
                                mvc.post()
                                        .uri(BASE + "/threads")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(json(body))))
                .hasStatus(HttpStatus.CREATED)
                .bodyText()
                .contains("\"status\":\"OPEN\"")
                .contains("\"body\":\"Why?\"");
    }

    @Test
    void postThreadWithBadAnchorOrBlankBodyIs400() {
        String badAnchor = "{\"kind\":\"LINE\",\"path\":\"a\",\"body\":\"x\"}";
        String blank = "{\"kind\":\"PULL_REQUEST\",\"body\":\" \"}";

        assertThat(
                        withToken(
                                mvc.post()
                                        .uri(BASE + "/threads")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(badAnchor)))
                .hasStatus(HttpStatus.UNPROCESSABLE_CONTENT)
                .bodyText()
                .contains("\"code\":\"review.invalid-anchor\"");
        assertThat(
                        withToken(
                                mvc.post()
                                        .uri(BASE + "/threads")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(blank)))
                .hasStatus(HttpStatus.BAD_REQUEST)
                .bodyText()
                .contains("validation.not-blank");
    }

    @Test
    void writeRefusedForScopeIs403WithTheScopeAndTokenPage() {
        provider.failure.set(new ProviderFailure(Outcome.MISSING_SCOPE, "no write"));
        String body = "{\"kind\":\"PULL_REQUEST\",\"body\":\"hi\"}";

        assertThat(
                        withToken(
                                mvc.post()
                                        .uri(BASE + "/threads")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(body)))
                .hasStatus(HttpStatus.FORBIDDEN)
                .bodyText()
                .contains("\"code\":\"review.forbidden\"")
                .contains("requiredScopes");
    }

    @Test
    void replyReturns201() {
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
        assertThat(provider.statuses).containsEntry("t1", ThreadStatus.RESOLVED);
    }

    @Test
    void putDecisionReturns204AndRejectsAnOptionTheProviderLacks() {
        assertThat(
                        withToken(
                                mvc.put()
                                        .uri(BASE + "/decision")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"decision\":\"APPROVE\"}")))
                .hasStatus(HttpStatus.NO_CONTENT);
        assertThat(provider.decisions.values()).containsExactly(ReviewDecision.APPROVE);
        assertThat(
                        withToken(
                                mvc.put()
                                        .uri(BASE + "/decision")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"decision\":\"COMMENT\"}")))
                .hasStatus(HttpStatus.UNPROCESSABLE_CONTENT)
                .bodyText()
                .contains("\"code\":\"review.decision-unsupported\"");
    }

    @Test
    void putViewedReturns204AndStoresTheMark() {
        assertThat(
                        withToken(
                                mvc.put()
                                        .uri(BASE + "/viewed")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(
                                                "{\"path\":\"src/a.ts\",\"objectId\":\"AbC\",\"viewed\":true}")))
                .hasStatus(HttpStatus.NO_CONTENT);
        verify(state).setViewed(CONNECTION, REF, "src/a.ts", "AbC", true);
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
    }

    @Test
    void getDraftsListsThem() {
        when(state.drafts(CONNECTION, REF))
                .thenReturn(
                        List.of(
                                new DraftResponse(
                                        "pr", "wip", Instant.parse("2026-12-20T10:00:00Z"))));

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
        verify(state).saveDraft(eq(CONNECTION), eq(REF), eq("file:src/a.ts:RIGHT:3"), eq("  "));
    }

    @Test
    void putDraftWithUnknownKeyShapeIs400() {
        assertThat(
                        withToken(
                                mvc.put()
                                        .uri(BASE + "/drafts?key=other")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"body\":\"x\"}")))
                .hasStatus(HttpStatus.UNPROCESSABLE_CONTENT)
                .bodyText()
                .contains("\"code\":\"review.invalid-draft-key\"");
        verify(state, never()).saveDraft(any(), any(), any(), any());
    }

    @Test
    void noActiveConnectionIs404() {
        when(connections.active()).thenReturn(Optional.empty());

        assertThat(withToken(mvc.get().uri(BASE)))
                .hasStatus(HttpStatus.NOT_FOUND)
                .bodyText()
                .contains("\"code\":\"review.not-found\"");
    }
}
