package com.dragonsoftworks.zendiff.azuredevops.internal;

import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsThreadReader.Activity;
import com.dragonsoftworks.zendiff.shared.provider.Identity;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestState;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;
import com.dragonsoftworks.zendiff.shared.provider.ReviewDecision;
import com.dragonsoftworks.zendiff.shared.provider.Reviewer;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import org.jspecify.annotations.Nullable;
import org.springframework.web.util.UriComponentsBuilder;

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
final class AzureDevOpsPullRequestMapping {

    static final int VOTE_APPROVE = 10;
    static final int VOTE_APPROVE_WITH_SUGGESTIONS = 5;
    static final int VOTE_WAIT = -5;
    static final int VOTE_REJECT = -10;

    private static final String HEADS_PREFIX = "refs/heads/";

    private AzureDevOpsPullRequestMapping() {}

    static PullRequestSummary toSummary(
            AdoPullRequest pr, Activity activity, String base, String project) {
        String repo = Optional.ofNullable(pr.repository()).map(AdoRepository::name).orElse("");
        Instant updatedAt =
                Optional.ofNullable(activity.lastUpdated())
                        .filter(last -> last.isAfter(pr.creationDate()))
                        .orElseGet(pr::creationDate);
        return new PullRequestSummary(
                pr.pullRequestId(),
                Optional.ofNullable(pr.title()).orElse(""),
                Boolean.TRUE.equals(pr.isDraft()),
                state(pr.status()),
                Optional.ofNullable(pr.repository()).map(AdoRepository::id).orElse(""),
                repo,
                identity(pr.createdBy()),
                reviewers(pr.reviewers()),
                stripBranchPrefix(pr.sourceRefName()),
                stripBranchPrefix(pr.targetRefName()),
                pr.creationDate(),
                updatedAt,
                activity.commentCount(),
                webUrl(base, project, repo, pr.pullRequestId()));
    }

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

    static PullRequestState state(@Nullable String status) {
        return switch (Optional.ofNullable(status).orElse("").toLowerCase(Locale.ROOT)) {
            case "completed" -> PullRequestState.MERGED;
            case "abandoned" -> PullRequestState.CLOSED;
            default -> PullRequestState.OPEN;
        };
    }

    private static Identity identity(@Nullable AdoIdentity who) {
        return Optional.ofNullable(who)
                .map(w ->
                        new Identity(
                                Optional.ofNullable(w.id()).orElse(""),
                                Optional.ofNullable(w.displayName()).orElse(""),
                                Boolean.TRUE.equals(w.isContainer())))
                .orElseGet(() -> new Identity("", "", false));
    }

    private static List<Reviewer> reviewers(@Nullable List<AdoReviewer> reviewers) {
        return Optional.ofNullable(reviewers).orElseGet(List::of).stream()
                .filter(Objects::nonNull)
                .map(r ->
                        new Reviewer(
                                identity(new AdoIdentity(r.id(), r.displayName(), r.isContainer())),
                                Boolean.TRUE.equals(r.isRequired()),
                                decision(r.vote())))
                .toList();
    }

    private static String stripBranchPrefix(@Nullable String ref) {
        if (ref == null) {
            return "";
        }
        return ref.startsWith(HEADS_PREFIX) ? ref.substring(HEADS_PREFIX.length()) : ref;
    }

    private static String webUrl(String base, String project, String repo, long id) {
        UriComponentsBuilder url = UriComponentsBuilder.fromUriString(base).pathSegment(project);
        if (!repo.isBlank()) {
            url.pathSegment("_git", repo);
        }
        return url.pathSegment("pullrequest", String.valueOf(id)).build().encode().toUriString();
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
