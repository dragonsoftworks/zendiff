package com.dragonsoftworks.zendiff.review;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

import com.dragonsoftworks.zendiff.connections.ActiveConnectionService;
import com.dragonsoftworks.zendiff.review.internal.ReviewStateService;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestRef;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.modulith.test.ApplicationModuleTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.util.Map;
import java.util.UUID;

/** Viewed marks and drafts against the real SQLite schema built by Flyway. */
@ApplicationModuleTest
class ReviewStateModuleTest {

    @MockitoBean private ActiveConnectionService connections;
    @Autowired private ReviewStateService state;
    @Autowired private JdbcTemplate jdbc;

    private UUID connection;
    private final PullRequestRef ref = new PullRequestRef("repo-" + UUID.randomUUID(), 7);

    @BeforeEach
    void connectionRow() {
        connection = UUID.randomUUID();
        jdbc.update(
                "INSERT INTO connection (id, name, provider_kind, server_url, project, active,"
                        + " version, created_at, updated_at) VALUES (?, 'c', 'AZURE_DEVOPS', 'u',"
                        + " 'p', 0, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)",
                connection.toString());
    }

    @Test
    void viewedMarkStoresTheLowerCaseObjectIdAndReplacesItOnRemark() {
        state.setViewed(connection, ref, "src/a.ts", "AbC", true);
        assertThat(state.viewedObjectIds(connection, ref)).containsEntry("src/a.ts", "abc");

        state.setViewed(connection, ref, "src/a.ts", "DEF", true);

        assertThat(state.viewedObjectIds(connection, ref))
                .containsOnly(Map.entry("src/a.ts", "def"));
    }

    @Test
    void unmarkRemovesTheMarkAndOtherPullRequestsAreUntouched() {
        var other = new PullRequestRef(ref.repositoryId(), 8);
        state.setViewed(connection, ref, "a", "1", true);
        state.setViewed(connection, other, "a", "1", true);

        state.setViewed(connection, ref, "a", "1", false);

        assertThat(state.viewedObjectIds(connection, ref)).isEmpty();
        assertThat(state.viewedObjectIds(connection, other)).containsKey("a");
    }

    @Test
    void draftIsStoredUpdatedAndListedByKey() {
        state.saveDraft(connection, ref, "reply:t1", "first");
        state.saveDraft(connection, ref, "pr", "overall");
        state.saveDraft(connection, ref, "pr", "overall v2");

        assertThat(state.drafts(connection, ref))
                .extracting(DraftResponse::key, DraftResponse::body)
                .containsExactly(tuple("pr", "overall v2"), tuple("reply:t1", "first"));
    }

    @Test
    void blankDraftBodyDeletesTheDraft() {
        state.saveDraft(connection, ref, "pr", "text");

        state.saveDraft(connection, ref, "pr", "  \n ");

        assertThat(state.drafts(connection, ref)).isEmpty();
        state.saveDraft(connection, ref, "pr", "");
        assertThat(state.drafts(connection, ref)).isEmpty();
    }

    @Test
    void deletingTheConnectionRemovesItsState() {
        state.setViewed(connection, ref, "a", "1", true);
        state.saveDraft(connection, ref, "pr", "x");

        jdbc.update("DELETE FROM connection WHERE id = ?", connection.toString());

        assertThat(state.viewedObjectIds(connection, ref)).isEmpty();
        assertThat(state.drafts(connection, ref)).isEmpty();
    }
}
