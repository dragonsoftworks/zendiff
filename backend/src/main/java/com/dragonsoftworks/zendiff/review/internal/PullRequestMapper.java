package com.dragonsoftworks.zendiff.review.internal;

import com.dragonsoftworks.zendiff.review.PullRequestResponse;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;

import org.mapstruct.Mapper;
import org.mapstruct.ReportingPolicy;

/** Provider summary to inbox row mapping. */
@Mapper(unmappedTargetPolicy = ReportingPolicy.ERROR)
public interface PullRequestMapper {

    PullRequestResponse toResponse(PullRequestSummary summary, boolean mine);
}
