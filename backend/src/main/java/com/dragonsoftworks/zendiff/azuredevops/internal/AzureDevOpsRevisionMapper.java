package com.dragonsoftworks.zendiff.azuredevops.internal;

import com.dragonsoftworks.zendiff.shared.provider.ChangeKind;
import com.dragonsoftworks.zendiff.shared.provider.FileChange;
import com.dragonsoftworks.zendiff.shared.provider.Revision;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import org.jspecify.annotations.Nullable;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.Named;
import org.mapstruct.ReportingPolicy;

import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Azure DevOps iteration and change JSON and its mapping onto the neutral model. The reader checks
 * that an iteration is complete and that a change has a usable path before it maps.
 */
@Mapper(unmappedTargetPolicy = ReportingPolicy.ERROR)
interface AzureDevOpsRevisionMapper {

    @Mapping(target = "id", source = "id", qualifiedByName = "text")
    @Mapping(target = "ordinal", source = "id")
    @Mapping(target = "baseSha", source = "commonRefCommit", qualifiedByName = "sha")
    @Mapping(target = "headSha", source = "sourceRefCommit", qualifiedByName = "sha")
    @Mapping(target = "startSha", ignore = true)
    @Mapping(target = "createdAt", source = "createdDate")
    Revision toRevision(AdoIteration it);

    @Mapping(target = "path", source = "entry", qualifiedByName = "path")
    @Mapping(target = "oldPath", source = "entry", qualifiedByName = "oldPath")
    @Mapping(target = "kind", source = "entry", qualifiedByName = "kind")
    @Mapping(target = "oldObjectId", source = "entry", qualifiedByName = "oldObjectId")
    @Mapping(target = "newObjectId", source = "entry", qualifiedByName = "newObjectId")
    @Mapping(target = "trackingId", source = "entry", qualifiedByName = "trackingId")
    FileChange toChange(AdoChange entry);

    @Named("text")
    static String text(Integer id) {
        return String.valueOf(id);
    }

    @Named("sha")
    static @Nullable String sha(@Nullable AdoCommit commit) {
        return commit == null || commit.commitId() == null || commit.commitId().isBlank()
                ? null
                : commit.commitId();
    }

    /** Null when the entry has no usable path. */
    @Named("path")
    static @Nullable String path(AdoChange entry) {
        String itemPath = entry.item() == null ? null : usable(entry.item().path());
        String originalPath = usable(entry.originalPath());
        return kind(entry) == ChangeKind.DELETE && originalPath != null ? originalPath : itemPath;
    }

    @Named("oldPath")
    static @Nullable String oldPath(AdoChange entry) {
        return kind(entry) == ChangeKind.RENAME ? usable(entry.originalPath()) : null;
    }

    @Named("kind")
    static ChangeKind kind(AdoChange entry) {
        return kind(kinds(entry.changeType()));
    }

    @Named("oldObjectId")
    static @Nullable String oldObjectId(AdoChange entry) {
        return kind(entry) == ChangeKind.ADD || entry.item() == null
                ? null
                : lower(entry.item().originalObjectId());
    }

    @Named("newObjectId")
    static @Nullable String newObjectId(AdoChange entry) {
        return kind(entry) == ChangeKind.DELETE || entry.item() == null
                ? null
                : lower(entry.item().objectId());
    }

    @Named("trackingId")
    static @Nullable String trackingId(AdoChange entry) {
        Integer id = entry.changeTrackingId();
        return id == null || id == 0 ? null : String.valueOf(id);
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

    @JsonIgnoreProperties(ignoreUnknown = true)
    record IterationList(List<AdoIteration> value) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record AdoIteration(
            Integer id,
            Instant createdDate,
            AdoCommit sourceRefCommit,
            AdoCommit commonRefCommit) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record AdoCommit(String commitId) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record ChangeList(List<AdoChange> changeEntries, Integer nextSkip) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    record AdoChange(
            Integer changeTrackingId, String changeType, String originalPath, AdoItem item) {

        boolean isFolder() {
            return item != null
                    && (Boolean.TRUE.equals(item.isFolder())
                            || "tree".equalsIgnoreCase(item.gitObjectType()));
        }
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record AdoItem(
            String objectId,
            String originalObjectId,
            String path,
            String gitObjectType,
            Boolean isFolder) {}
}
