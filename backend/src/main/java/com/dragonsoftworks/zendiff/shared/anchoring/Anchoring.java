package com.dragonsoftworks.zendiff.shared.anchoring;

import java.util.Arrays;
import java.util.List;

/** Places a comment anchor made on one revision of a file onto later revisions. */
public final class Anchoring {

    private Anchoring() {}

    /**
     * Places an anchor made on {@code from} onto {@code to}.
     *
     * @param anchor the range on {@code from}
     * @param from file content of the revision the anchor was made on
     * @param to file content of the later revision, same side
     * @return the moved anchor, or the best-known position flagged outdated. {@link
     *     OutdatedReason#DELETED} only when nothing sits between the nearest unchanged lines around
     *     the range; an edited line next to the deleted range (above or below) fills that gap, so
     *     the anchor is {@link OutdatedReason#EDITED} at that line.
     */
    public static Placement place(Anchor anchor, String from, String to) {
        List<String> old = lines(from);
        requireInside(anchor, old);
        return place(anchor, old, lines(to));
    }

    private static void requireInside(Anchor anchor, List<String> lines) {
        if (anchor.endLine() > lines.size()) {
            throw new IllegalArgumentException(
                    "anchor " + anchor + " is outside a file of " + lines.size() + " lines");
        }
    }

    private static Placement place(Anchor anchor, List<String> old, List<String> next) {
        int[] map = LineDiff.match(old, next);
        int first = anchor.startLine() - 1;
        int last = anchor.endLine() - 1;
        if (intact(map, first, last)) {
            return new Placement.Placed(new Anchor(anchor.side(), map[first] + 1, map[last] + 1));
        }
        int before = -1;
        for (int i = first - 1; i >= 0 && before < 0; i--) {
            before = map[i];
        }
        int after = next.size();
        for (int i = last + 1; i < map.length && after == next.size(); i++) {
            after = map[i] < 0 ? next.size() : map[i];
        }
        boolean noneSurvive = Arrays.stream(map, first, last + 1).allMatch(i -> i < 0);
        OutdatedReason reason =
                noneSurvive && after == before + 1 ? OutdatedReason.DELETED : OutdatedReason.EDITED;
        int lastLine = Math.max(1, next.size());
        int start = Math.min(before + 2, lastLine);
        int end = Math.min(Math.max(start, after), lastLine);
        return new Placement.Outdated(new Anchor(anchor.side(), start, end), reason);
    }

    /**
     * Places an anchor across a chain of revisions R1 to Rn. Once outdated it stays outdated with
     * its first reason, and its best-known position keeps following later revisions; after a
     * revision that emptied the file, it sits on line 1 of the next revision.
     *
     * @param anchor the range on the first revision
     * @param revisions file contents, oldest first; the anchor was made on the first
     * @return the placement on the last revision
     */
    public static Placement placeAcross(Anchor anchor, List<String> revisions) {
        if (revisions.isEmpty()) {
            throw new IllegalArgumentException("at least one revision is required");
        }
        Placement placement = new Placement.Placed(anchor);
        List<String> old = lines(revisions.getFirst());
        requireInside(anchor, old);
        for (int i = 1; i < revisions.size(); i++) {
            List<String> next = lines(revisions.get(i));
            Placement step =
                    old.isEmpty()
                            ? new Placement.Outdated(
                                    new Anchor(anchor.side(), 1, 1), OutdatedReason.DELETED)
                            : place(placement.anchor(), old, next);
            old = next;
            placement =
                    switch (placement) {
                        case Placement.Placed _ -> step;
                        case Placement.Outdated outdated ->
                                new Placement.Outdated(step.anchor(), outdated.reason());
                    };
        }
        return placement;
    }

    private static boolean intact(int[] map, int first, int last) {
        for (int i = first; i <= last; i++) {
            if (map[i] < 0 || (i > first && map[i] != map[i - 1] + 1)) {
                return false;
            }
        }
        return true;
    }

    /**
     * Splits content into lines on LF, CRLF and CR only, as the providers do; other separators
     * (form feed, U+2028, ...) stay inside a line. A final line terminator does not start an extra
     * line.
     */
    static List<String> lines(String content) {
        if (content.isEmpty()) {
            return List.of();
        }
        String[] parts = content.split("\r\n|\r|\n", -1);
        int count =
                content.endsWith("\n") || content.endsWith("\r") ? parts.length - 1 : parts.length;
        return List.of(parts).subList(0, count);
    }
}
