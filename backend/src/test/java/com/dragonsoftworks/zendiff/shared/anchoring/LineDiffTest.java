package com.dragonsoftworks.zendiff.shared.anchoring;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.Random;
import java.util.stream.IntStream;

class LineDiffTest {

    @Test
    void matchesALongestCommonSubsequence() {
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

    /** Each side of the unchanged line deletes and inserts {@code perSide / 2} distinct lines. */
    @Test
    void unchangedLineIsMatchedJustBelowTheEditCap() {
        assertThat(keepMatched(LineDiff.MAX_EDITS / 4)).isTrue();
    }

    @Test
    void unchangedLineIsNotMatchedJustPastTheEditCap() {
        assertThat(keepMatched(LineDiff.MAX_EDITS / 4 + 1)).isFalse();
    }

    private static boolean keepMatched(int replacedPerSide) {
        List<String> from = new ArrayList<>();
        List<String> to = new ArrayList<>();
        for (int i = 0; i < replacedPerSide; i++) {
            from.add("old above " + i);
            to.add("new above " + i);
        }
        from.add("keep");
        to.add("keep");
        for (int i = 0; i < replacedPerSide; i++) {
            from.add("old below " + i);
            to.add("new below " + i);
        }
        return LineDiff.match(from, to)[replacedPerSide] == replacedPerSide;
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
