package com.dragonsoftworks.zendiff.shared.anchoring;

import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Myers' O(ND) line diff in linear space (divide and conquer on the middle snake, Myers 1986,
 * section 4b). Memory grows with the file size, never with the square of the edit count. Past
 * {@link #MAX_EDITS} edits in one part, that part keeps no matched lines (anchors in it become
 * outdated), which bounds the time to O((N+M) * MAX_EDITS).
 */
final class LineDiff {

    /** Edit count past which a part is treated as fully rewritten. */
    static final int MAX_EDITS = 20_000;

    private final int[] a;
    private final int[] b;
    private final int[] map;
    private int[] forward = new int[0];
    private int[] backward = new int[0];

    private LineDiff(int[] a, int[] b) {
        this.a = a;
        this.b = b;
        this.map = new int[a.length];
        Arrays.fill(map, -1);
    }

    /**
     * Matches unchanged lines.
     *
     * @return for each line of {@code from}, the index of the same line in {@code to}, or -1 when
     *     it was deleted or edited
     */
    static int[] match(List<String> from, List<String> to) {
        Map<String, Integer> ids = new HashMap<>();
        LineDiff diff = new LineDiff(intern(from, ids), intern(to, ids));
        diff.diff(0, from.size(), 0, to.size());
        return diff.map;
    }

    private static int[] intern(List<String> lines, Map<String, Integer> ids) {
        int[] out = new int[lines.size()];
        for (int i = 0; i < out.length; i++) {
            out[i] = ids.computeIfAbsent(lines.get(i), _ -> ids.size());
        }
        return out;
    }

    private void diff(int fromLo, int fromHi, int toLo, int toHi) {
        int aLo = fromLo;
        int aHi = fromHi;
        int bLo = toLo;
        int bHi = toHi;
        while (aLo < aHi && bLo < bHi && a[aLo] == b[bLo]) {
            map[aLo] = bLo;
            aLo++;
            bLo++;
        }
        while (aLo < aHi && bLo < bHi && a[aHi - 1] == b[bHi - 1]) {
            aHi--;
            bHi--;
            map[aHi] = bHi;
        }
        if (aLo == aHi || bLo == bHi) {
            return;
        }
        int[] snake = new Search(aLo, aHi, bLo, bHi).middleSnake();
        if (snake.length == 0) {
            return;
        }
        int x = aLo + snake[0];
        int y = bLo + snake[1];
        int length = snake[2] - snake[0];
        for (int i = 0; i < length; i++) {
            map[x + i] = y + i;
        }
        diff(aLo, x, bLo, y);
        diff(x + length, aHi, y + length, bHi);
    }

    private static int next(int[] v, int offset, int k, int d) {
        boolean down = k == -d || (k != d && v[offset + k - 1] < v[offset + k + 1]);
        return down ? v[offset + k + 1] : v[offset + k - 1] + 1;
    }

    /** One middle-snake search on a part whose ends differ, so its edit count is at least 2. */
    private final class Search {

        private static final int[] NONE = new int[0];

        private final int aLo;
        private final int aHi;
        private final int bLo;
        private final int bHi;
        private final int n;
        private final int m;
        private final int delta;
        private final boolean odd;
        private final int max;
        private final int limit;
        private final int offset;

        Search(int aLo, int aHi, int bLo, int bHi) {
            this.aLo = aLo;
            this.aHi = aHi;
            this.bLo = bLo;
            this.bHi = bHi;
            this.n = aHi - aLo;
            this.m = bHi - bLo;
            this.delta = n - m;
            this.odd = (delta & 1) != 0;
            this.max = (n + m + 1) / 2;
            this.limit = Math.min(max, MAX_EDITS / 2 + 1);
            this.offset = limit + 1;
        }

        /**
         * Finds the middle snake of an optimal path.
         *
         * @return start x, start y and end x relative to the part, or empty past the cap
         */
        int[] middleSnake() {
            int size = 2 * limit + 3;
            if (forward.length < size) {
                forward = new int[size];
                backward = new int[size];
            }
            forward[offset + 1] = 0;
            backward[offset + 1] = 0;
            for (int d = 0; d <= limit; d++) {
                int[] snake = forwardStep(d);
                if (snake.length == 0) {
                    snake = backwardStep(d);
                }
                if (snake.length > 0) {
                    return snake;
                }
            }
            return NONE;
        }

        private int[] forwardStep(int d) {
            for (int k = -d; k <= d; k += 2) {
                int startX = next(forward, offset, k, d);
                int x = startX;
                while (x < n && x - k < m && a[aLo + x] == b[bLo + x - k]) {
                    x++;
                }
                forward[offset + k] = x;
                int c = delta - k;
                if (odd && Math.abs(c) <= d - 1 && x + backward[offset + c] >= n) {
                    return new int[] {startX, startX - k, x};
                }
            }
            return NONE;
        }

        private int[] backwardStep(int d) {
            for (int c = -d; c <= d; c += 2) {
                int startX = next(backward, offset, c, d);
                int x = startX;
                while (x < n && x - c < m && a[aHi - 1 - x] == b[bHi - 1 - x + c]) {
                    x++;
                }
                backward[offset + c] = x;
                int k = delta - c;
                if (!odd && Math.abs(k) <= d && x + forward[offset + k] >= n) {
                    return new int[] {n - x, m - x + c, n - startX};
                }
            }
            return NONE;
        }
    }
}
