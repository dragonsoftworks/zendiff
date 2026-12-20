package com.dragonsoftworks.zendiff.review.internal;

import com.dragonsoftworks.zendiff.review.PullRequestDetailResponse;
import com.dragonsoftworks.zendiff.review.PullRequestResponse;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;
import com.dragonsoftworks.zendiff.shared.provider.ReviewDecision;

import org.jspecify.annotations.Nullable;
import org.mapstruct.Mapper;
import org.mapstruct.ReportingPolicy;

/** Provider summary to inbox row mapping. */
@Mapper(unmappedTargetPolicy = ReportingPolicy.ERROR)
public interface PullRequestMapper {

    PullRequestResponse toResponse(
            PullRequestSummary summary,
            boolean mine,
            @Nullable ReviewDecision myDecision,
            boolean awaitingMyVote);

    PullRequestDetailResponse toDetail(
            PullRequestSummary summary,
            String description,
            boolean mine,
            @Nullable ReviewDecision myDecision);
}
