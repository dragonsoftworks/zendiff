package com.dragonsoftworks.zendiff.review;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.dragonsoftworks.zendiff.connections.ActiveConnectionService;
import com.dragonsoftworks.zendiff.review.internal.ReviewStateService;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestRef;

import org.junit.jupiter.api.Test;

import java.util.Optional;
import java.util.UUID;

/** Viewed marks and drafts need the active id only, never the keychain secret. */
class ReviewNotesServiceTest {

    private final ActiveConnectionService connections = mock(ActiveConnectionService.class);
    private final ReviewStateService state = mock(ReviewStateService.class);
    private final ReviewNotesService notes = new ReviewNotesService(connections, state);
    private final PullRequestRef ref = new PullRequestRef("r", 7);

    @Test
    void draftsUseTheActiveIdWithoutReadingTheSecret() {
        UUID id = UUID.randomUUID();
        when(connections.activeId()).thenReturn(Optional.of(id));

        notes.drafts(ref);

        verify(state).drafts(id, ref);
        verify(connections, org.mockito.Mockito.never()).active();
    }

    @Test
    void noActiveConnectionIsNotFound() {
        when(connections.activeId()).thenReturn(Optional.empty());

        assertThatThrownBy(() -> notes.drafts(ref)).isInstanceOf(ReviewNotFound.class);
    }
}
