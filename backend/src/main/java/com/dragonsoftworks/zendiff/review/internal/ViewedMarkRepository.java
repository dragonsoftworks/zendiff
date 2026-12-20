package com.dragonsoftworks.zendiff.review.internal;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

interface ViewedMarkRepository extends JpaRepository<ViewedMark, UUID> {

    List<ViewedMark> findByConnectionIdAndRepositoryIdAndPullRequestId(
            UUID connectionId, String repositoryId, long pullRequestId);

    Optional<ViewedMark> findByConnectionIdAndRepositoryIdAndPullRequestIdAndPath(
            UUID connectionId, String repositoryId, long pullRequestId, String path);

    long deleteByConnectionIdAndRepositoryIdAndPullRequestIdAndPath(
            UUID connectionId, String repositoryId, long pullRequestId, String path);
}
