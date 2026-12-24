package com.dragonsoftworks.zendiff.review;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.dragonsoftworks.zendiff.connections.ActiveConnection;
import com.dragonsoftworks.zendiff.connections.ActiveConnectionService;
import com.dragonsoftworks.zendiff.connections.FakeProvider;
import com.dragonsoftworks.zendiff.review.internal.ProviderAccess;
import com.dragonsoftworks.zendiff.review.internal.ReviewMapperImpl;
import com.dragonsoftworks.zendiff.shared.provider.AnchorKind;
import com.dragonsoftworks.zendiff.shared.provider.Capabilities;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestRef;
import com.dragonsoftworks.zendiff.shared.provider.ReviewDecision;
import com.dragonsoftworks.zendiff.shared.provider.Side;
import com.dragonsoftworks.zendiff.shared.provider.ThreadStatus;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

class ReviewActionServiceTest {

    private static final PullRequestRef REF = new PullRequestRef("repo-1", 7);

    private final FakeProvider provider = new FakeProvider();
    private final ActiveConnectionService connections = mock(ActiveConnectionService.class);
    private final ReviewActionService service =
            new ReviewActionService(
                    new ProviderAccess(List.of(provider), connections), new ReviewMapperImpl());

    ReviewActionServiceTest() {
        when(connections.active())
                .thenReturn(
                        Optional.of(
                                new ActiveConnection(
                                        UUID.randomUUID(),
                                        ProviderKind.AZURE_DEVOPS,
                                        new ConnectionTarget("https://dev.azure.com/acme", "Web"),
                                        "pat-123")));
    }

    private static NewThreadRequest line(Integer start, Integer end) {
        return new NewThreadRequest(
                AnchorKind.LINE, "src/a.ts", Side.RIGHT, start, end, "r2", "5", "text");
    }

    @Test
    void decisionOutsideOptionsIs400() {
        assertThatThrownBy(() -> service.setDecision(REF, ReviewDecision.COMMENT))
                .isInstanceOfSatisfying(
                        ReviewInvalid.class,
                        e -> {
                            assertThat(e.getStatus()).isEqualTo(HttpStatus.UNPROCESSABLE_CONTENT);
                            assertThat(e.getCode()).isEqualTo("review.decision-unsupported");
                        });
        assertThat(provider.decisions).isEmpty();
    }

    @Test
    void decisionInOptionsGoesToProviderForTheCurrentUser() {
        service.setDecision(REF, ReviewDecision.APPROVE);

        assertThat(provider.decisions.values()).containsExactly(ReviewDecision.APPROVE);
    }

    @Test
    void statusWithoutThreadStatusCapabilityIs400() {
        Capabilities base = provider.capabilities();
        provider.capabilitiesOverride.set(
                new Capabilities(
                        false,
                        base.multiLineAnchor(),
                        base.suggestions(),
                        base.reviewerFilter(),
                        base.decisionOptions(),
                        base.stagedReviews(),
                        base.reactions(),
                        base.markdownFlavor(),
                        base.credentialKinds()));

        assertThatThrownBy(() -> service.setThreadStatus(REF, "t1", ThreadStatus.RESOLVED))
                .isInstanceOfSatisfying(
                        ReviewInvalid.class,
                        e -> assertThat(e.getCode()).isEqualTo("review.thread-status-unsupported"));
        assertThat(provider.statuses).isEmpty();
    }

    @Test
    void statusWithCapabilityReachesProvider() {
        service.setThreadStatus(REF, "t1", ThreadStatus.WONT_FIX);

        assertThat(provider.statuses).containsEntry("t1", ThreadStatus.WONT_FIX);
    }

    @Test
    void invalidAnchorIs400() {
        assertThatThrownBy(() -> service.createThread(REF, line(5, 3)))
                .isInstanceOfSatisfying(
                        ReviewInvalid.class,
                        e -> assertThat(e.getCode()).isEqualTo("review.invalid-anchor"));
        assertThatThrownBy(() ->
                        service.createThread(
                                REF,
                                new NewThreadRequest(
                                        AnchorKind.PULL_REQUEST,
                                        "x",
                                        null,
                                        null,
                                        null,
                                        null,
                                        null,
                                        "t")))
                .isInstanceOf(ReviewInvalid.class);
    }

    @Test
    void createThreadAndReplyMapProviderResults() {
        CommentThreadResponse created = service.createThread(REF, line(3, 4));
        CommentResponse reply =
                service.reply(
                        REF,
                        created.id(),
                        new ReplyRequest(created.comments().getFirst().id(), "ok"));

        assertThat(created.anchor().startLine()).isEqualTo(3);
        assertThat(created.comments()).extracting(CommentResponse::body).containsExactly("text");
        assertThat(reply.parentId()).isEqualTo(created.comments().getFirst().id());
        assertThat(reply.body()).isEqualTo("ok");
    }
}
