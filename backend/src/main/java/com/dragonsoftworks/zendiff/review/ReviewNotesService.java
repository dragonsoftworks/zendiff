package com.dragonsoftworks.zendiff.review;

import com.dragonsoftworks.zendiff.connections.ActiveConnectionService;
import com.dragonsoftworks.zendiff.review.internal.ReviewStateService;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestRef;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;

import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;

/** The user's own state for the active connection: viewed marks and drafts; no provider call. */
@Service
@RequiredArgsConstructor
public class ReviewNotesService {

    private static final Pattern KEY_FORMAT =
            Pattern.compile("pr|file:.+:(?:LEFT|RIGHT):\\d+|reply:\\S+");

    private final ActiveConnectionService connections;
    private final ReviewStateService state;

    /** Marks a file of the pull request viewed or not viewed on the active connection. */
    public void setViewed(PullRequestRef ref, ViewedRequest request) {
        state.setViewed(connectionId(), ref, request.path(), request.objectId(), request.viewed());
    }

    /** Returns the saved comment drafts of the pull request on the active connection. */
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
        return connections.activeId().orElseThrow(() -> new ReviewNotFound("No active connection"));
    }

    private static boolean validKey(String key) {
        return key.length() <= 4096 && KEY_FORMAT.matcher(key).matches();
    }
}
