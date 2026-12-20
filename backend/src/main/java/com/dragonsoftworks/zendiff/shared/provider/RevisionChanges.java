package com.dragonsoftworks.zendiff.shared.provider;

import java.util.List;

/**
 * Cumulative changes of a revision against the base; {@code skipped} counts entries with no path.
 */
public record RevisionChanges(String revisionId, List<FileChange> files, int skipped) {

    public RevisionChanges {
        files = List.copyOf(files);
    }
}
