package com.dragonsoftworks.zendiff.review.internal;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

interface ReviewDraftRepository extends JpaRepository<ReviewDraft, UUID> {

    List<ReviewDraft> findByConnectionIdAndRepositoryIdAndPullRequestIdOrderByDraftKeyAsc(
            UUID connectionId, String repositoryId, long pullRequestId);

    Optional<ReviewDraft> findByConnectionIdAndRepositoryIdAndPullRequestIdAndDraftKey(
            UUID connectionId, String repositoryId, long pullRequestId, String draftKey);

    long deleteByConnectionIdAndRepositoryIdAndPullRequestIdAndDraftKey(
            UUID connectionId, String repositoryId, long pullRequestId, String draftKey);
}
