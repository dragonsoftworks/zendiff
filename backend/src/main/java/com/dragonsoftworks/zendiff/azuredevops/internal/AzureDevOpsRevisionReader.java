package com.dragonsoftworks.zendiff.azuredevops.internal;

import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsHttp.ValidatedTarget;
import com.dragonsoftworks.zendiff.shared.provider.ChangeKind;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.FileChange;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestRef;
import com.dragonsoftworks.zendiff.shared.provider.Revision;
import com.dragonsoftworks.zendiff.shared.provider.RevisionChanges;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import lombok.RequiredArgsConstructor;

import org.jspecify.annotations.Nullable;

import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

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
                .map(AzureDevOpsRevisionReader::toRevision)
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
    private static int collect(List<AdoChange> entries, List<FileChange> files) {
        int skipped = 0;
        for (AdoChange entry : entries) {
            if (entry != null && entry.isFolder()) {
                continue;
            }
            FileChange change = entry == null ? null : toChange(entry);
            if (change == null) {
                skipped++;
            } else {
                files.add(change);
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

    private static Revision toRevision(AdoIteration it) {
        if (it.id() == null
                || it.createdDate() == null
                || sha(it.commonRefCommit()) == null
                || sha(it.sourceRefCommit()) == null) {
            throw new ProviderFailure(
                    Outcome.UNREACHABLE, "missing id, date or commit in iteration response");
        }
        return new Revision(
                String.valueOf(it.id()),
                it.id(),
                sha(it.commonRefCommit()),
                sha(it.sourceRefCommit()),
                null,
                it.createdDate());
    }

    private static @Nullable String sha(@Nullable AdoCommit commit) {
        return commit == null || commit.commitId() == null || commit.commitId().isBlank()
                ? null
                : commit.commitId();
    }

    /** Null when the entry has no usable path. */
    private static @Nullable FileChange toChange(AdoChange entry) {
        Set<String> kinds = kinds(entry.changeType());
        ChangeKind kind = kind(kinds);
        AdoItem item = entry.item();
        String itemPath = item == null ? null : usable(item.path());
        String originalPath = usable(entry.originalPath());
        String path = kind == ChangeKind.DELETE ? firstNonNull(originalPath, itemPath) : itemPath;
        if (path == null) {
            return null;
        }
        String newId = item == null ? null : lower(item.objectId());
        String oldId = item == null ? null : lower(item.originalObjectId());
        return new FileChange(
                path,
                kind == ChangeKind.RENAME ? originalPath : null,
                kind,
                kind == ChangeKind.ADD ? null : oldId,
                kind == ChangeKind.DELETE ? null : newId,
                entry.changeTrackingId() == null || entry.changeTrackingId() == 0
                        ? null
                        : String.valueOf(entry.changeTrackingId()));
    }

    /** Dominant kind of a comma list such as {@code "edit, rename"}: delete, add, rename, edit. */
    static ChangeKind kind(Set<String> kinds) {
        if (kinds.contains("delete")) {
            return ChangeKind.DELETE;
        }
        if (kinds.contains("add")) {
            return ChangeKind.ADD;
        }
        if (kinds.contains("rename")) {
            return ChangeKind.RENAME;
        }
        return ChangeKind.MODIFY;
    }

    private static Set<String> kinds(@Nullable String changeType) {
        return changeType == null
                ? Set.of()
                : Arrays.stream(changeType.split(","))
                        .map(s -> s.trim().toLowerCase(Locale.ROOT))
                        .collect(Collectors.toSet());
    }

    private static @Nullable String usable(@Nullable String path) {
        return path == null || path.isBlank() ? null : path;
    }

    private static @Nullable String lower(@Nullable String id) {
        return id == null || id.isBlank() ? null : id.toLowerCase(Locale.ROOT);
    }

    private static @Nullable String firstNonNull(@Nullable String a, @Nullable String b) {
        return a != null ? a : b;
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record IterationList(List<AdoIteration> value) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record AdoIteration(
            Integer id,
            Instant createdDate,
            AdoCommit sourceRefCommit,
            AdoCommit commonRefCommit) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record AdoCommit(String commitId) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record ChangeList(List<AdoChange> changeEntries, Integer nextSkip) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record AdoChange(
            Integer changeTrackingId, String changeType, String originalPath, AdoItem item) {

        boolean isFolder() {
            return item != null
                    && (Boolean.TRUE.equals(item.isFolder())
                            || "tree".equalsIgnoreCase(item.gitObjectType()));
        }
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record AdoItem(
            String objectId,
            String originalObjectId,
            String path,
            String gitObjectType,
            Boolean isFolder) {}
}
