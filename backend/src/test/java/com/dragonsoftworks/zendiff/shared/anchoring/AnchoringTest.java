package com.dragonsoftworks.zendiff.shared.anchoring;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;

import com.dragonsoftworks.zendiff.ZendiffApplication;

import org.junit.jupiter.api.Test;
import org.springframework.modulith.core.ApplicationModules;

import java.time.Duration;
import java.util.List;
import java.util.Random;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

class AnchoringTest {

    private static final String BASE = "a\nb\nc\nd\ne\n";

    private static Anchor right(int start, int end) {
        return new Anchor(Side.RIGHT, start, end);
    }

    private static Placement placed(int start, int end) {
        return new Placement.Placed(right(start, end));
    }

    private static Placement outdated(int start, int end, OutdatedReason reason) {
        return new Placement.Outdated(right(start, end), reason);
    }

    @Test
    void unchangedFileKeepsTheAnchor() {
        assertThat(Anchoring.place(right(2, 3), BASE, BASE)).isEqualTo(placed(2, 3));
    }

    @Test
    void insertsAboveMoveTheAnchorDown() {
        assertThat(Anchoring.place(right(3, 3), BASE, "x\ny\na\nb\nc\nd\ne\n"))
                .isEqualTo(placed(5, 5));
    }

    @Test
    void deletesAboveMoveTheAnchorUp() {
        assertThat(Anchoring.place(right(4, 5), BASE, "c\nd\ne\n")).isEqualTo(placed(2, 3));
    }

    @Test
    void changesBelowLeaveTheAnchor() {
        assertThat(Anchoring.place(right(2, 2), BASE, "a\nb\nc\nX\n")).isEqualTo(placed(2, 2));
    }

    @Test
    void deletedLineIsOutdatedAtTheLineThatFollowed() {
        assertThat(Anchoring.place(right(3, 3), BASE, "a\nb\nd\ne\n"))
                .isEqualTo(outdated(3, 3, OutdatedReason.DELETED));
    }

    @Test
    void deletedLastLinesAreOutdatedAtTheNewLastLine() {
        assertThat(Anchoring.place(right(4, 5), BASE, "a\nb\nc\n"))
                .isEqualTo(outdated(3, 3, OutdatedReason.DELETED));
    }

    @Test
    void editedLineIsOutdatedAtItsReplacement() {
        assertThat(Anchoring.place(right(3, 3), BASE, "a\nb\nC!\nd\ne\n"))
                .isEqualTo(outdated(3, 3, OutdatedReason.EDITED));
    }

    @Test
    void lineReplacedByTwoIsOutdatedOverBoth() {
        assertThat(Anchoring.place(right(3, 3), BASE, "a\nb\nc1\nc2\nd\ne\n"))
                .isEqualTo(outdated(3, 4, OutdatedReason.EDITED));
    }

    @Test
    void multiLineRangePartlyEditedIsOutdated() {
        assertThat(Anchoring.place(right(2, 4), BASE, "a\nb\nC\nd\ne\n"))
                .isEqualTo(outdated(2, 4, OutdatedReason.EDITED));
    }

    @Test
    void multiLineRangePartlyDeletedIsEdited() {
        assertThat(Anchoring.place(right(2, 4), BASE, "a\nb\nd\ne\n"))
                .isEqualTo(outdated(2, 3, OutdatedReason.EDITED));
    }

    @Test
    void lineInsertedInsideRangeIsOutdated() {
        assertThat(Anchoring.place(right(2, 3), BASE, "a\nb\nnew\nc\nd\ne\n"))
                .isEqualTo(outdated(2, 4, OutdatedReason.EDITED));
    }

    @Test
    void multiLineRangeUntouchedMovesWhole() {
        assertThat(Anchoring.place(right(2, 4), BASE, "z\na\nb\nc\nd\n")).isEqualTo(placed(3, 5));
    }

    @Test
    void chainComposesMovesAcrossRevisions() {
        List<String> revisions = List.of(BASE, "x\n" + BASE, "x\nb\nc\nd\ne\n" + "f\n");
        assertThat(Anchoring.placeAcross(right(4, 4), revisions)).isEqualTo(placed(4, 4));
    }

    @Test
    void chainKeepsFirstOutdatedReasonAndFollowsLaterMoves() {
        List<String> revisions = List.of(BASE, "a\nb\nd\ne\n", "top\na\nb\nd\nE\n");
        assertThat(Anchoring.placeAcross(right(3, 3), revisions))
                .isEqualTo(outdated(4, 4, OutdatedReason.DELETED));
    }

    @Test
    void chainOutdatesWhenALaterRevisionEdits() {
        List<String> revisions = List.of(BASE, "x\n" + BASE, "x\na\nb\nCC\nd\ne\n");
        assertThat(Anchoring.placeAcross(right(3, 3), revisions))
                .isEqualTo(outdated(4, 4, OutdatedReason.EDITED));
    }

    @Test
    void singleRevisionChainIsTheAnchorItself() {
        assertThat(Anchoring.placeAcross(right(1, 2), List.of(BASE))).isEqualTo(placed(1, 2));
    }

    @Test
    void fileEmptiedIsDeletedAtLineOne() {
        assertThat(Anchoring.place(right(2, 3), BASE, ""))
                .isEqualTo(outdated(1, 1, OutdatedReason.DELETED));
    }

    @Test
    void anchorOnEmptyFileIsRejected() {
        assertThatThrownBy(() -> Anchoring.place(right(1, 1), "", BASE))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void invalidRangeIsRejected() {
        assertThatThrownBy(() -> right(3, 2)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> right(0, 1)).isInstanceOf(IllegalArgumentException.class);
    }

    /** Decision: whitespace is significant, as on the providers; an indentation change outdates. */
    @Test
    void whitespaceOnlyChangeIsAnEdit() {
        assertThat(Anchoring.place(right(3, 3), BASE, "a\nb\n  c\nd\ne\n"))
                .isEqualTo(outdated(3, 3, OutdatedReason.EDITED));
        assertThat(Anchoring.place(right(3, 3), BASE, "a\nb\nc \nd\ne\n"))
                .isEqualTo(outdated(3, 3, OutdatedReason.EDITED));
    }

    /** Decision: line terminators are normalized; CRLF to LF alone does not outdate. */
    @Test
    void lineEndingChangeIsNotAnEdit() {
        assertThat(Anchoring.place(right(3, 3), BASE, "a\r\nb\r\nc\r\nd\r\ne\r\n"))
                .isEqualTo(placed(3, 3));
    }

    @Test
    void missingFinalNewlineDoesNotAddALine() {
        assertThat(Anchoring.lines("a\nb")).containsExactly("a", "b");
        assertThat(Anchoring.lines("a\nb\n")).containsExactly("a", "b");
        assertThat(Anchoring.lines("a\n\n")).containsExactly("a", "");
    }

    @Test
    void sideIsKept() {
        Anchor left = new Anchor(Side.LEFT, 2, 2);
        assertThat(Anchoring.place(left, BASE, "x\n" + BASE).anchor())
                .isEqualTo(new Anchor(Side.LEFT, 3, 3));
    }

    @Test
    void repeatedLinesAndScatteredEditsMatchTheUnchangedLine() {
        String from = numbered(2000, -1);
        String to = "new\n" + numbered(2000, 1001).replace("line 1500\n", "");
        assertThat(Anchoring.place(right(1200, 1200), from, to)).isEqualTo(placed(1201, 1201));
        assertThat(Anchoring.place(right(1001, 1001), from, to))
                .isEqualTo(outdated(1002, 1002, OutdatedReason.EDITED));
    }

    private static String numbered(int count, int editedLine) {
        return IntStream.rangeClosed(1, count)
                .mapToObj(i ->
                        i == editedLine ? "edited\n" : (i % 10 == 0 ? "}\n" : "line " + i + "\n"))
                .collect(Collectors.joining());
    }

    @Test
    void editAtLineOneIsOutdated() {
        assertThat(Anchoring.place(right(1, 1), BASE, "A\nb\nc\nd\ne\n"))
                .isEqualTo(outdated(1, 1, OutdatedReason.EDITED));
    }

    @Test
    void deleteAtLineOneIsDeletedAtTheNewFirstLine() {
        assertThat(Anchoring.place(right(1, 1), BASE, "b\nc\nd\ne\n"))
                .isEqualTo(outdated(1, 1, OutdatedReason.DELETED));
    }

    @Test
    void rangeToEndOfFileEditedIsOutdatedToTheEnd() {
        assertThat(Anchoring.place(right(4, 5), BASE, "a\nb\nc\nD\nE\n"))
                .isEqualTo(outdated(4, 5, OutdatedReason.EDITED));
    }

    /** Documented on place: an edit just above a deleted range fills the gap, so it is EDITED. */
    @Test
    void deletedLineWithEditAboveIsEditedAtTheEditedLine() {
        assertThat(Anchoring.place(right(3, 3), BASE, "a\nB\nd\ne\n"))
                .isEqualTo(outdated(2, 2, OutdatedReason.EDITED));
    }

    @Test
    void chainThroughAnEmptiedFileStaysDeleted() {
        assertThat(Anchoring.placeAcross(right(2, 3), List.of(BASE, "", BASE)))
                .isEqualTo(outdated(1, 1, OutdatedReason.DELETED));
    }

    @Test
    void onlyLfCrlfAndCrSplitLines() {
        assertThat(Anchoring.lines("a\fb\u2028c\u2029d\u000Be\u0085f\r\ng\rh\n"))
                .containsExactly("a\fb\u2028c\u2029d\u000Be\u0085f", "g", "h");
    }

    @Test
    void fullRewriteOfALargeFileIsOutdatedInBoundedTime() {
        String from = numbered(8000, -1);
        String to = from.replace("line", "rewritten").replace("}", "{");
        Placement placement =
                assertTimeoutPreemptively(
                        Duration.ofSeconds(5), () -> Anchoring.place(right(4000, 4000), from, to));
        assertThat(placement).isInstanceOf(Placement.Outdated.class);
        assertThat(placement.anchor()).isEqualTo(right(1, 8000));
    }

    @Test
    void rewriteBeyondTheEditCapIsOutdatedInBoundedTime() {
        int lines = LineDiff.MAX_EDITS * 3 / 4;
        String from = numbered(lines, -1);
        String to = from.replace("line", "rewritten").replace("}", "{");
        Placement placement =
                assertTimeoutPreemptively(
                        Duration.ofSeconds(5),
                        () -> Anchoring.place(right(lines / 2, lines / 2), from, to));
        assertThat(placement).isInstanceOf(Placement.Outdated.class);
    }

    @Test
    void placementsRejectNulls() {
        assertThatThrownBy(() -> new Placement.Placed(null))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new Placement.Outdated(null, OutdatedReason.EDITED))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new Placement.Outdated(right(1, 1), null))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void anchoringIsANamedInterfaceModulesMayUse() {
        assertThat(
                        ApplicationModules.of(ZendiffApplication.class)
                                .getModuleByName("shared")
                                .orElseThrow()
                                .getNamedInterfaces()
                                .getByName("anchoring"))
                .isPresent();
    }

    @Test
    void lineDiffMatchesALongestCommonSubsequence() {
        Random random = new Random(7);
        for (int run = 0; run < 2000; run++) {
            List<String> from = randomLines(random);
            List<String> to = randomLines(random);
            int[] map = LineDiff.match(from, to);
            int matched = 0;
            int last = -1;
            for (int i = 0; i < map.length; i++) {
                if (map[i] >= 0) {
                    assertThat(map[i]).isGreaterThan(last);
                    assertThat(to.get(map[i])).isEqualTo(from.get(i));
                    last = map[i];
                    matched++;
                }
            }
            assertThat(matched).as("%s -> %s", from, to).isEqualTo(lcs(from, to));
        }
    }

    private static List<String> randomLines(Random random) {
        return IntStream.range(0, random.nextInt(12))
                .mapToObj(i -> String.valueOf((char) ('a' + random.nextInt(3))))
                .toList();
    }

    private static int lcs(List<String> a, List<String> b) {
        int[][] t = new int[a.size() + 1][b.size() + 1];
        for (int i = 1; i <= a.size(); i++) {
            for (int j = 1; j <= b.size(); j++) {
                t[i][j] =
                        a.get(i - 1).equals(b.get(j - 1))
                                ? t[i - 1][j - 1] + 1
                                : Math.max(t[i - 1][j], t[i][j - 1]);
            }
        }
        return t[a.size()][b.size()];
    }
}
