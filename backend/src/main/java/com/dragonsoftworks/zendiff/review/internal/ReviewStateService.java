package com.dragonsoftworks.zendiff.review.internal;

import com.dragonsoftworks.zendiff.review.DraftResponse;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestRef;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * The user's own review state in SQLite: viewed marks and drafts, per connection, repository and
 * pull request. Makes no provider call.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ReviewStateService {

    private final ViewedMarkRepository viewed;
    private final ReviewDraftRepository drafts;

    /** Path to the lower-case object id it was marked viewed at. */
    public Map<String, String> viewedObjectIds(UUID connectionId, PullRequestRef ref) {
        return viewed
                .findByConnectionIdAndRepositoryIdAndPullRequestId(
                        connectionId, ref.repositoryId(), ref.id())
                .stream()
                .collect(Collectors.toMap(ViewedMark::getPath, ViewedMark::getObjectId));
    }

    /** Marks a path viewed at {@code objectId}, or removes the mark. */
    @Transactional
    public void setViewed(
            UUID connectionId, PullRequestRef ref, String path, String objectId, boolean mark) {
        if (!mark) {
            viewed.deleteByConnectionIdAndRepositoryIdAndPullRequestIdAndPath(
                    connectionId, ref.repositoryId(), ref.id(), path);
            return;
        }
        String id = objectId.toLowerCase(Locale.ROOT);
        viewed.findByConnectionIdAndRepositoryIdAndPullRequestIdAndPath(
                        connectionId, ref.repositoryId(), ref.id(), path)
                .ifPresentOrElse(
                        row -> row.update(id),
                        () ->
                                viewed.save(
                                        new ViewedMark(
                                                connectionId,
                                                ref.repositoryId(),
                                                ref.id(),
                                                path,
                                                id)));
    }

    public List<DraftResponse> drafts(UUID connectionId, PullRequestRef ref) {
        return drafts
                .findByConnectionIdAndRepositoryIdAndPullRequestIdOrderByDraftKeyAsc(
                        connectionId, ref.repositoryId(), ref.id())
                .stream()
                .map(d -> new DraftResponse(d.getDraftKey(), d.getBody(), d.getUpdatedAt()))
                .toList();
    }

    /** Stores a draft; a blank body deletes it. */
    @Transactional
    public void saveDraft(UUID connectionId, PullRequestRef ref, String key, String body) {
        if (body.isBlank()) {
            drafts.deleteByConnectionIdAndRepositoryIdAndPullRequestIdAndDraftKey(
                    connectionId, ref.repositoryId(), ref.id(), key);
            return;
        }
        drafts.findByConnectionIdAndRepositoryIdAndPullRequestIdAndDraftKey(
                        connectionId, ref.repositoryId(), ref.id(), key)
                .ifPresentOrElse(
                        row -> row.update(body),
                        () ->
                                drafts.save(
                                        new ReviewDraft(
                                                connectionId,
                                                ref.repositoryId(),
                                                ref.id(),
                                                key,
                                                body)));
    }
}
