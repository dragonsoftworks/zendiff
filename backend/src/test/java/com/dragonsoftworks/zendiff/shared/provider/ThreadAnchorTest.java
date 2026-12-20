package com.dragonsoftworks.zendiff.shared.provider;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.dragonsoftworks.zendiff.shared.anchoring.Side;

import org.junit.jupiter.api.Test;

class ThreadAnchorTest {

    @Test
    void pullRequestAnchorHasNothingElse() {
        assertThat(new ThreadAnchor(AnchorKind.PULL_REQUEST, null, null, null, null).kind())
                .isEqualTo(AnchorKind.PULL_REQUEST);
        assertThatThrownBy(() -> new ThreadAnchor(AnchorKind.PULL_REQUEST, "a", null, null, null))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void fileAnchorHasOnlyAPath() {
        assertThat(new ThreadAnchor(AnchorKind.FILE, "a", null, null, null).path()).isEqualTo("a");
        assertThatThrownBy(() -> new ThreadAnchor(AnchorKind.FILE, null, null, null, null))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new ThreadAnchor(AnchorKind.FILE, "a", Side.LEFT, null, null))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void lineAnchorNeedsPathSideAndAnOrderedRangeFromOne() {
        assertThat(new ThreadAnchor(AnchorKind.LINE, "a", Side.LEFT, 1, 1).endLine()).isEqualTo(1);
        assertThatThrownBy(() -> new ThreadAnchor(AnchorKind.LINE, "a", Side.LEFT, 0, 1))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new ThreadAnchor(AnchorKind.LINE, "a", Side.LEFT, 3, 2))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new ThreadAnchor(AnchorKind.LINE, "a", null, 1, 1))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new ThreadAnchor(AnchorKind.LINE, null, Side.LEFT, 1, 1))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
