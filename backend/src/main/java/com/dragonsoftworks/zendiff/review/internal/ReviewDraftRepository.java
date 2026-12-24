package com.dragonsoftworks.zendiff.review.internal;

import com.dragonsoftworks.zendiff.core.SmallTable;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

interface ReviewDraftRepository extends JpaRepository<ReviewDraft, UUID> {

    @SmallTable(reason = "one user's unsent drafts on one pull request")
    List<ReviewDraft> findByConnectionIdAndRepositoryIdAndPullRequestIdOrderByDraftKeyAsc(
            UUID connectionId, String repositoryId, long pullRequestId);

    Optional<ReviewDraft> findByConnectionIdAndRepositoryIdAndPullRequestIdAndDraftKey(
            UUID connectionId, String repositoryId, long pullRequestId, String draftKey);

    @Modifying
    @Query(
            """
            DELETE FROM ReviewDraft e
            WHERE e.connectionId = :connectionId
                AND e.repositoryId = :repositoryId
                AND e.pullRequestId = :pullRequestId
                AND e.draftKey = :draftKey
            """)
    int removeDraft(
            @Param("connectionId") UUID connectionId,
            @Param("repositoryId") String repositoryId,
            @Param("pullRequestId") long pullRequestId,
            @Param("draftKey") String draftKey);
}
