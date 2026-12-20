package com.dragonsoftworks.zendiff.review;

import com.dragonsoftworks.zendiff.review.internal.ProviderAccess;
import com.dragonsoftworks.zendiff.review.internal.ReviewStateService;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestRef;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;

import java.util.List;
import java.util.UUID;

/** The user's own state for the active connection: viewed marks and drafts; no provider call. */
@Service
@RequiredArgsConstructor
public class ReviewNotesService {

    private final ProviderAccess access;
    private final ReviewStateService state;

    public void setViewed(PullRequestRef ref, ViewedRequest request) {
        state.setViewed(connectionId(), ref, request.path(), request.objectId(), request.viewed());
    }

    public List<DraftResponse> drafts(PullRequestRef ref) {
        return state.drafts(connectionId(), ref);
    }

    /** Stores the draft under {@code key}; a blank body deletes it. */
    public void saveDraft(PullRequestRef ref, String key, String body) {
        if (!validKey(key)) {
            throw new ReviewInvalid(
                    "review.invalid-draft-key",
                    "A draft key is pr, file:<path>:<side>:<line> or reply:<threadId>",
                    "key");
        }
        state.saveDraft(connectionId(), ref, key, body);
    }

    private UUID connectionId() {
        return access.session().connectionId();
    }

    private static boolean validKey(String key) {
        return key.length() <= 4096
                && ("pr".equals(key)
                        || key.startsWith("file:") && key.length() > "file:".length()
                        || key.startsWith("reply:") && key.length() > "reply:".length());
    }
}
