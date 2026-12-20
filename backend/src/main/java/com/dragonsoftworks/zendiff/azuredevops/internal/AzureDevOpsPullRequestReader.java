package com.dragonsoftworks.zendiff.azuredevops.internal;

import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsHttp.ProbeResult;
import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsHttp.ValidatedTarget;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import org.springframework.web.util.UriComponentsBuilder;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/** Pages and maps active Azure DevOps pull requests into {@link PullRequestSummary} records. */
@Slf4j
@RequiredArgsConstructor
class AzureDevOpsPullRequestReader {

    static final int PAGE_SIZE = 100;
    static final int MAX_PAGES = 100;

    private static final String HEADS_PREFIX = "refs/heads/";

    private final AzureDevOpsHttp http;
    private final JsonMapper json;

    List<PullRequestSummary> openPullRequests(ConnectionTarget target, String secret) {
        return openPullRequests(target, secret, PAGE_SIZE, MAX_PAGES);
    }

    List<PullRequestSummary> openPullRequests(
            ConnectionTarget target, String secret, int pageSize, int maxPages) {
        ValidatedTarget valid = AzureDevOpsHttp.requireValid(target, secret);
        List<PullRequestSummary> all = new ArrayList<>();
        int skip = 0;
        for (int page = 0; page < maxPages; page++) {
            List<PullRequestSummary> items = fetchPullRequestPage(valid, pageSize, skip);
            all.addAll(items);
            if (items.size() < pageSize) {
                return List.copyOf(all);
            }
            skip += items.size();
        }
        throw new ProviderFailure(Outcome.UNREACHABLE, "too many pull request pages");
    }

    private List<PullRequestSummary> fetchPullRequestPage(
            ValidatedTarget target, int pageSize, int skip) {
        ProbeResult result =
                http.execute(
                        target,
                        "pull requests",
                        true,
                        api ->
                                api.pullRequests(
                                        target.uriFactory(),
                                        target.project(),
                                        pageSize,
                                        skip,
                                        AzureDevOpsClient.API_VERSION,
                                        target.authHeader(),
                                        AzureDevOpsHttp.MAX_LIST_BODY_BYTES));
        if (result.rejection() != null) {
            throw AzureDevOpsHttp.toFailure(result.rejection());
        }
        return parsePullRequests(result.body(), target.base(), target.project(), target.host());
    }

    private List<PullRequestSummary> parsePullRequests(
            String body, String base, String project, String host) {
        PullRequestList list;
        try {
            list = json.readValue(body, PullRequestList.class);
        } catch (JacksonException e) {
            log.debug("Azure DevOps pull requests response was not valid JSON on {}", host);
            throw new ProviderFailure(Outcome.UNREACHABLE, "invalid pull requests JSON", e);
        }
        if (list == null || list.value() == null) {
            throw new ProviderFailure(Outcome.UNREACHABLE, "invalid pull requests JSON");
        }
        return list.value().stream().map(pr -> toSummary(pr, base, project)).toList();
    }

    private static PullRequestSummary toSummary(AdoPullRequest pr, String base, String project) {
        if (pr.creationDate() == null || pr.pullRequestId() == null) {
            throw new ProviderFailure(
                    Outcome.UNREACHABLE, "missing id or creationDate in pull request response");
        }
        String repo = Optional.ofNullable(pr.repository()).map(AdoRepository::name).orElse("");
        String author =
                Optional.ofNullable(pr.createdBy()).map(AdoIdentity::displayName).orElse("");
        String authorId = Optional.ofNullable(pr.createdBy()).map(AdoIdentity::id).orElse("");
        return new PullRequestSummary(
                pr.pullRequestId(),
                Optional.ofNullable(pr.title()).orElse(""),
                Boolean.TRUE.equals(pr.isDraft()),
                repo,
                author,
                authorId,
                stripBranchPrefix(pr.sourceRefName()),
                stripBranchPrefix(pr.targetRefName()),
                pr.creationDate(),
                webUrl(base, project, repo, pr.pullRequestId()));
    }

    private static String stripBranchPrefix(String ref) {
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
    private record PullRequestList(List<AdoPullRequest> value) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record AdoPullRequest(
            Long pullRequestId,
            String title,
            Boolean isDraft,
            AdoRepository repository,
            AdoIdentity createdBy,
            String sourceRefName,
            String targetRefName,
            Instant creationDate) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record AdoRepository(String name) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record AdoIdentity(String id, String displayName) {}
}
