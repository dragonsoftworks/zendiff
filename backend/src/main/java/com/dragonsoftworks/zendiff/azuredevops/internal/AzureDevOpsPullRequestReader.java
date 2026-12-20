package com.dragonsoftworks.zendiff.azuredevops.internal;

import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsHttp.ProbeResult;
import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsHttp.ValidatedTarget;
import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsPullRequestMapper.AdoPullRequest;
import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsPullRequestMapper.AdoRepository;
import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsPullRequestMapper.PullRequestList;
import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsThreadReader.Activity;
import com.dragonsoftworks.zendiff.core.concurrency.BoundedFanOut;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestDetail;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestRef;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicLong;
import java.util.stream.IntStream;

/**
 * Pages active Azure DevOps pull requests, then reads each one's threads in parallel (bounded) for
 * the comment count and last activity, and maps them into {@link PullRequestSummary} records.
 */
@Slf4j
@RequiredArgsConstructor
class AzureDevOpsPullRequestReader {

    static final Limits LIMITS = new Limits(100, 100, 32L * 1024 * 1024, 8, 500, 64L * 1024 * 1024);

    private final AzureDevOpsHttp http;
    private final JsonMapper json;
    private final AzureDevOpsThreadReader threads;
    private final AzureDevOpsPullRequestMapper mapper;

    /**
     * Paging and fan-out bounds: page size, page count, total characters across all pages, thread
     * calls in flight at once, total thread calls, and cumulative thread response bytes.
     */
    record Limits(
            int pageSize,
            int maxPages,
            long maxTotalChars,
            int parallelism,
            int maxThreadCalls,
            long maxTotalThreadBytes) {}

    List<PullRequestSummary> openPullRequests(ConnectionTarget target, String secret) {
        return openPullRequests(target, secret, LIMITS);
    }

    List<PullRequestSummary> openPullRequests(
            ConnectionTarget target, String secret, Limits limits) {
        ValidatedTarget valid = AzureDevOpsHttp.requireValid(target, secret);
        List<AdoPullRequest> prs = activePullRequests(valid, limits);
        long threadCalls = prs.stream().filter(pr -> !repositoryId(pr).isEmpty()).count();
        if (threadCalls > limits.maxThreadCalls()) {
            throw new ProviderFailure(Outcome.UNREACHABLE, "too many pull request thread calls");
        }
        AtomicLong threadBytes = new AtomicLong();
        BoundedFanOut fanOut = new BoundedFanOut(limits.parallelism());
        List<Future<Activity>> activity =
                prs.stream()
                        .map(pr ->
                                fanOut.fork(() ->
                                        activityOf(
                                                valid,
                                                pr,
                                                threadBytes,
                                                limits.maxTotalThreadBytes())))
                        .toList();
        fanOut.join(e -> new ProviderFailure(Outcome.UNREACHABLE, "interrupted", e));
        return IntStream.range(0, prs.size())
                .mapToObj(i ->
                        mapper.toSummary(
                                prs.get(i),
                                activity.get(i).resultNow(),
                                valid.base(),
                                valid.project()))
                .toList();
    }

    /**
     * The single-pull-request read: the full markdown description (list rows are cut at 400
     * characters). Comment count and activity stay empty; threads come from their own read.
     */
    PullRequestDetail detail(ConnectionTarget target, String secret, PullRequestRef ref) {
        ValidatedTarget valid = AzureDevOpsHttp.requireValid(target, secret);
        if (!AzureDevOpsHttp.isSafeSegment(ref.repositoryId())) {
            throw new ProviderFailure(Outcome.UNREACHABLE, "invalid repository id");
        }
        String body =
                http.text(
                        valid,
                        "pull request",
                        api ->
                                api.pullRequest(
                                        valid.uriFactory(),
                                        valid.project(),
                                        ref.repositoryId(),
                                        ref.id(),
                                        AzureDevOpsClient.API_VERSION,
                                        valid.authHeader(),
                                        AzureDevOpsHttp.MAX_LIST_BODY_BYTES));
        AdoPullRequest pr = AzureDevOpsHttp.parse(json, body, AdoPullRequest.class, "pull request");
        if (pr.creationDate() == null || pr.pullRequestId() == null) {
            throw new ProviderFailure(
                    Outcome.UNREACHABLE, "missing id or creationDate in pull request response");
        }
        String description =
                AzureDevOpsHttp.parse(json, body, Description.class, "pull request").description();
        return new PullRequestDetail(
                mapper.toSummary(pr, Activity.NONE, valid.base(), valid.project()),
                description == null ? "" : description);
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record Description(String description) {}

    private Activity activityOf(
            ValidatedTarget target,
            AdoPullRequest pr,
            AtomicLong threadBytes,
            long maxTotalThreadBytes) {
        String repoId = repositoryId(pr);
        return repoId.isEmpty()
                ? Activity.NONE
                : threads.activity(
                        target, repoId, pr.pullRequestId(), threadBytes, maxTotalThreadBytes);
    }

    private static String repositoryId(AdoPullRequest pr) {
        return Optional.ofNullable(pr.repository())
                .map(AdoRepository::id)
                .filter(id -> !id.isBlank())
                .orElse("");
    }

    /** All pages, deduplicated by id (a page shifts when a pull request opens meanwhile). */
    private List<AdoPullRequest> activePullRequests(ValidatedTarget target, Limits limits) {
        Map<Long, AdoPullRequest> all = new LinkedHashMap<>();
        long chars = 0;
        int skip = 0;
        for (int page = 0; page < limits.maxPages(); page++) {
            String body = fetchPage(target, limits.pageSize(), skip);
            chars += body.length();
            if (chars > limits.maxTotalChars()) {
                throw new ProviderFailure(Outcome.UNREACHABLE, "pull request list too large");
            }
            List<AdoPullRequest> items = parse(body, target.host());
            int before = all.size();
            items.forEach(pr -> all.putIfAbsent(pr.pullRequestId(), pr));
            if (items.size() < limits.pageSize()) {
                return List.copyOf(all.values());
            }
            if (all.size() == before) {
                throw new ProviderFailure(Outcome.UNREACHABLE, "pull request page repeated");
            }
            skip += items.size();
        }
        throw new ProviderFailure(Outcome.UNREACHABLE, "too many pull request pages");
    }

    private String fetchPage(ValidatedTarget target, int pageSize, int skip) {
        ProbeResult result =
                http.execute(
                        target,
                        "pull requests",
                        Outcome.PROJECT_NOT_FOUND,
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
        return result.body();
    }

    private List<AdoPullRequest> parse(String body, String host) {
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
        list.value()
                .forEach(pr -> {
                    if (pr == null || pr.creationDate() == null || pr.pullRequestId() == null) {
                        throw new ProviderFailure(
                                Outcome.UNREACHABLE,
                                "missing id or creationDate in pull request response");
                    }
                });
        return list.value();
    }
}
