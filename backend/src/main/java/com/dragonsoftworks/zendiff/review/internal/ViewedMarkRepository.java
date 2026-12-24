package com.dragonsoftworks.zendiff.review.internal;

import com.dragonsoftworks.zendiff.core.SmallTable;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

interface ViewedMarkRepository extends JpaRepository<ViewedMark, UUID> {

    @SmallTable(reason = "at most one mark per file of one pull request")
    List<ViewedMark> findByConnectionIdAndRepositoryIdAndPullRequestId(
            UUID connectionId, String repositoryId, long pullRequestId);

    Optional<ViewedMark> findByConnectionIdAndRepositoryIdAndPullRequestIdAndPath(
            UUID connectionId, String repositoryId, long pullRequestId, String path);

    @Modifying
    @Query(
            """
            DELETE FROM ViewedMark e
            WHERE e.connectionId = :connectionId
                AND e.repositoryId = :repositoryId
                AND e.pullRequestId = :pullRequestId
                AND e.path = :path
            """)
    int removeMark(
            @Param("connectionId") UUID connectionId,
            @Param("repositoryId") String repositoryId,
            @Param("pullRequestId") long pullRequestId,
            @Param("path") String path);
}
