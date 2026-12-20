package com.dragonsoftworks.zendiff.azuredevops.internal;

import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsHttp.ValidatedTarget;
import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsRevisionMapper.AdoChange;
import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsRevisionMapper.AdoIteration;
import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsRevisionMapper.ChangeList;
import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsRevisionMapper.IterationList;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.FileChange;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestRef;
import com.dragonsoftworks.zendiff.shared.provider.Revision;
import com.dragonsoftworks.zendiff.shared.provider.RevisionChanges;

import lombok.RequiredArgsConstructor;

import tools.jackson.databind.json.JsonMapper;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;

/**
 * Reads the iterations (revisions) of a pull request and the files each one changed against the
 * merge base. Change pages are followed by {@code nextSkip}: the server may ignore {@code $top}.
 */
@RequiredArgsConstructor
class AzureDevOpsRevisionReader {

    static final int PAGE_SIZE = 2000;
    static final int MAX_PAGES = 50;

    private final AzureDevOpsHttp http;
    private final JsonMapper json;
    private final AzureDevOpsRevisionMapper mapper;

    List<Revision> revisions(ConnectionTarget target, String secret, PullRequestRef ref) {
        ValidatedTarget valid = AzureDevOpsHttp.requireValid(target, secret);
        String repo = repository(ref);
        String body =
                http.text(
                        valid,
                        "iterations",
                        api ->
                                api.iterations(
                                        valid.uriFactory(),
                                        valid.project(),
                                        repo,
                                        ref.id(),
                                        AzureDevOpsClient.API_VERSION,
                                        valid.authHeader(),
                                        AzureDevOpsHttp.MAX_LIST_BODY_BYTES));
        IterationList list = AzureDevOpsHttp.parse(json, body, IterationList.class, "iterations");
        if (list.value() == null) {
            throw new ProviderFailure(Outcome.UNREACHABLE, "invalid iterations JSON");
        }
        return list.value().stream()
                .filter(Objects::nonNull)
                .sorted(
                        Comparator.comparing(
                                AdoIteration::id, Comparator.nullsLast(Comparator.naturalOrder())))
                .map(this::toRevision)
                .toList();
    }

    RevisionChanges changes(
            ConnectionTarget target, String secret, PullRequestRef ref, String revisionId) {
        ValidatedTarget valid = AzureDevOpsHttp.requireValid(target, secret);
        String repo = repository(ref);
        if (!revisionId.chars().allMatch(Character::isDigit) || revisionId.isEmpty()) {
            throw new ProviderFailure(Outcome.UNREACHABLE, "invalid revision id");
        }
        List<FileChange> files = new ArrayList<>();
        int skipped = 0;
        int skip = 0;
        for (int page = 0; page < MAX_PAGES; page++) {
            int from = skip;
            String body =
                    http.text(
                            valid,
                            "iteration changes",
                            api ->
                                    api.iterationChanges(
                                            valid.uriFactory(),
                                            valid.project(),
                                            repo,
                                            ref.id(),
                                            revisionId,
                                            PAGE_SIZE,
                                            from,
                                            AzureDevOpsClient.API_VERSION,
                                            valid.authHeader(),
                                            AzureDevOpsHttp.MAX_LIST_BODY_BYTES));
            ChangeList list = AzureDevOpsHttp.parse(json, body, ChangeList.class, "changes");
            List<AdoChange> entries =
                    list.changeEntries() == null ? List.of() : list.changeEntries();
            skipped += collect(entries, files);
            Integer next = list.nextSkip();
            if (entries.isEmpty() || next == null || next <= skip) {
                return new RevisionChanges(revisionId, files, skipped);
            }
            skip = next;
        }
        throw new ProviderFailure(Outcome.UNREACHABLE, "too many change pages");
    }

    /** Adds the usable entries to {@code files}; returns how many had no usable path. */
    private int collect(List<AdoChange> entries, List<FileChange> files) {
        int skipped = 0;
        for (AdoChange entry : entries) {
            if (entry != null && entry.isFolder()) {
                continue;
            }
            if (entry == null || AzureDevOpsRevisionMapper.path(entry) == null) {
                skipped++;
            } else {
                files.add(mapper.toChange(entry));
            }
        }
        return skipped;
    }

    private static String repository(PullRequestRef ref) {
        if (!AzureDevOpsHttp.isSafeSegment(ref.repositoryId())) {
            throw new ProviderFailure(Outcome.UNREACHABLE, "invalid repository id");
        }
        return ref.repositoryId();
    }

    private Revision toRevision(AdoIteration it) {
        if (it.id() == null
                || it.createdDate() == null
                || AzureDevOpsRevisionMapper.sha(it.commonRefCommit()) == null
                || AzureDevOpsRevisionMapper.sha(it.sourceRefCommit()) == null) {
            throw new ProviderFailure(
                    Outcome.UNREACHABLE, "missing id, date or commit in iteration response");
        }
        return mapper.toRevision(it);
    }
}
