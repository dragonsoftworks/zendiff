package com.dragonsoftworks.zendiff.azuredevops.internal;

import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsThreadReader.Activity;
import com.dragonsoftworks.zendiff.shared.provider.Identity;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestState;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;
import com.dragonsoftworks.zendiff.shared.provider.ReviewDecision;
import com.dragonsoftworks.zendiff.shared.provider.Reviewer;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import org.jspecify.annotations.Nullable;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.Named;
import org.mapstruct.ReportingPolicy;
import org.springframework.web.util.UriComponentsBuilder;
import org.springframework.web.util.UriUtils;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;

/**
 * Azure DevOps pull request JSON and its mapping onto the neutral model: status active, completed
 * and abandoned become open, merged and closed; votes 10, 5, -5 and -10 become approve,
 * approve-with-suggestions, wait and reject, anything else (0, no vote) reset.
 */
@Mapper(unmappedTargetPolicy = ReportingPolicy.ERROR)
interface AzureDevOpsPullRequestMapper {

    int VOTE_APPROVE = 10;
    int VOTE_APPROVE_WITH_SUGGESTIONS = 5;
    int VOTE_WAIT = -5;
    int VOTE_REJECT = -10;

    String HEADS_PREFIX = "refs/heads/";

    @Mapping(target = "id", source = "pr.pullRequestId", qualifiedByName = "requiredId")
    @Mapping(target = "title", source = "pr.title", qualifiedByName = "text")
    @Mapping(target = "draft", source = "pr.isDraft", qualifiedByName = "flag")
    @Mapping(target = "state", source = "pr.status", qualifiedByName = "state")
    @Mapping(target = "repositoryId", source = "pr.repository", qualifiedByName = "repoId")
    @Mapping(target = "repo", source = "pr.repository", qualifiedByName = "repoName")
    @Mapping(target = "author", source = "pr.createdBy", qualifiedByName = "identity")
    @Mapping(target = "reviewers", source = "pr.reviewers", qualifiedByName = "reviewers")
    @Mapping(target = "source", source = "pr.sourceRefName", qualifiedByName = "branch")
    @Mapping(target = "target", source = "pr.targetRefName", qualifiedByName = "branch")
    @Mapping(target = "createdAt", source = "pr.creationDate")
    @Mapping(target = "updatedAt", expression = "java(updatedAt(pr, activity))")
    @Mapping(target = "commentCount", source = "activity.commentCount")
    @Mapping(target = "url", expression = "java(webUrl(base, project, pr))")
    PullRequestSummary toSummary(AdoPullRequest pr, Activity activity, String base, String project);

    static ReviewDecision decision(@Nullable Integer vote) {
        int value = vote == null ? 0 : vote;
        return switch (value) {
            case VOTE_APPROVE -> ReviewDecision.APPROVE;
            case VOTE_APPROVE_WITH_SUGGESTIONS -> ReviewDecision.APPROVE_WITH_SUGGESTIONS;
            case VOTE_WAIT -> ReviewDecision.WAIT;
            case VOTE_REJECT -> ReviewDecision.REJECT;
            default -> ReviewDecision.RESET;
        };
    }

    @Named("state")
    static PullRequestState state(@Nullable String status) {
        return switch (Objects.requireNonNullElse(status, "").toLowerCase(Locale.ROOT)) {
            case "completed" -> PullRequestState.MERGED;
            case "abandoned" -> PullRequestState.CLOSED;
            default -> PullRequestState.OPEN;
        };
    }

    /** A pull request without an id is rejected (NullPointerException), never mapped to 0. */
    @Named("requiredId")
    static long requiredId(@Nullable Long id) {
        return Objects.requireNonNull(id, "pullRequestId");
    }

    @Named("text")
    default String text(@Nullable String value) {
        return Objects.requireNonNullElse(value, "");
    }

    @Named("flag")
    default boolean flag(@Nullable Boolean value) {
        return Boolean.TRUE.equals(value);
    }

    @Named("repoId")
    default String repoId(@Nullable AdoRepository repository) {
        return Optional.ofNullable(repository).map(AdoRepository::id).orElse("");
    }

    @Named("repoName")
    default String repoName(@Nullable AdoRepository repository) {
        return Optional.ofNullable(repository).map(AdoRepository::name).orElse("");
    }

    @Named("identity")
    default Identity identity(@Nullable AdoIdentity who) {
        return Optional.ofNullable(who)
                .map(w -> new Identity(text(w.id()), text(w.displayName()), flag(w.isContainer())))
                .orElseGet(() -> new Identity("", "", false));
    }

    @Named("reviewers")
    default List<Reviewer> reviewers(@Nullable List<AdoReviewer> reviewers) {
        return Objects.requireNonNullElse(reviewers, List.<AdoReviewer>of()).stream()
                .filter(Objects::nonNull)
                .map(this::reviewer)
                .toList();
    }

    @Mapping(target = "identity", source = ".", qualifiedByName = "reviewerIdentity")
    @Mapping(target = "isRequired", source = "isRequired", qualifiedByName = "flag")
    @Mapping(target = "decision", source = "vote", qualifiedByName = "decision")
    Reviewer reviewer(AdoReviewer reviewer);

    @Named("reviewerIdentity")
    default Identity reviewerIdentity(AdoReviewer r) {
        return identity(new AdoIdentity(r.id(), r.displayName(), r.isContainer()));
    }

    @Named("decision")
    default ReviewDecision voteDecision(@Nullable Integer vote) {
        return decision(vote);
    }

    @Named("branch")
    default String stripBranchPrefix(@Nullable String ref) {
        if (ref == null) {
            return "";
        }
        return ref.startsWith(HEADS_PREFIX) ? ref.substring(HEADS_PREFIX.length()) : ref;
    }

    default Instant updatedAt(AdoPullRequest pr, Activity activity) {
        return Optional.ofNullable(activity.lastUpdated())
                .filter(last -> last.isAfter(pr.creationDate()))
                .orElseGet(pr::creationDate);
    }

    default String webUrl(String base, String project, AdoPullRequest pr) {
        String repo = repoName(pr.repository());
        // The base is already an encoded URI: encode only the segments added here.
        UriComponentsBuilder url =
                UriComponentsBuilder.fromUriString(base).pathSegment(segment(project));
        if (!repo.isBlank() && AzureDevOpsHttp.isSafeSegment(repo)) {
            url.pathSegment("_git", segment(repo));
        }
        return url.pathSegment("pullrequest", String.valueOf(requiredId(pr.pullRequestId())))
                .build(true)
                .toUriString();
    }

    private static String segment(String value) {
        return UriUtils.encodePathSegment(value, StandardCharsets.UTF_8);
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record PullRequestList(List<AdoPullRequest> value) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record AdoPullRequest(
            Long pullRequestId,
            String title,
            Boolean isDraft,
            String status,
            AdoRepository repository,
            AdoIdentity createdBy,
            List<AdoReviewer> reviewers,
            String sourceRefName,
            String targetRefName,
            Instant creationDate) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record AdoRepository(String id, String name) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record AdoIdentity(String id, String displayName, Boolean isContainer) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record AdoReviewer(
            String id, String displayName, Boolean isContainer, Integer vote, Boolean isRequired) {}
}
