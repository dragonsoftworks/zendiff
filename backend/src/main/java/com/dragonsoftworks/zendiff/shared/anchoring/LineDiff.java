package com.dragonsoftworks.zendiff.shared.anchoring;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * Myers' O(ND) line diff. Strips the common prefix and suffix first, then keeps one slice of the
 * frontier per edit step, so memory grows with the square of the edit count, not the file size.
 */
final class LineDiff {

    private LineDiff() {}

    /**
     * Matches unchanged lines.
     *
     * @return for each line of {@code from}, the index of the same line in {@code to}, or -1 when
     *     it was deleted or edited
     */
    static int[] match(List<String> from, List<String> to) {
        int[] map = new int[from.size()];
        Arrays.fill(map, -1);
        int prefix = 0;
        while (prefix < from.size()
                && prefix < to.size()
                && from.get(prefix).equals(to.get(prefix))) {
            map[prefix] = prefix;
            prefix++;
        }
        int suffix = 0;
        while (suffix < from.size() - prefix
                && suffix < to.size() - prefix
                && from.get(from.size() - 1 - suffix).equals(to.get(to.size() - 1 - suffix))) {
            map[from.size() - 1 - suffix] = to.size() - 1 - suffix;
            suffix++;
        }
        List<String> a = from.subList(prefix, from.size() - suffix);
        List<String> b = to.subList(prefix, to.size() - suffix);
        myers(a, b, map, prefix);
        return map;
    }

    private static void myers(List<String> a, List<String> b, int[] map, int shift) {
        int n = a.size();
        int m = b.size();
        int max = n + m;
        int offset = max + 1;
        int[] v = new int[2 * max + 3];
        List<int[]> trace = new ArrayList<>();
        for (int d = 0; d <= max; d++) {
            trace.add(Arrays.copyOfRange(v, offset - d, offset + d + 1));
            for (int k = -d; k <= d; k += 2) {
                int x = takesInsert(v, offset, k, d) ? v[offset + k + 1] : v[offset + k - 1] + 1;
                int y = x - k;
                while (x < n && y < m && a.get(x).equals(b.get(y))) {
                    x++;
                    y++;
                }
                v[offset + k] = x;
                if (x >= n && y >= m) {
                    backtrack(trace, n, m, map, shift);
                    return;
                }
            }
        }
    }

    private static boolean takesInsert(int[] v, int offset, int k, int d) {
        return k == -d || (k != d && v[offset + k - 1] < v[offset + k + 1]);
    }

    private static void backtrack(List<int[]> trace, int n, int m, int[] map, int shift) {
        int x = n;
        int y = m;
        for (int d = trace.size() - 1; d >= 0; d--) {
            int[] snap = trace.get(d);
            int k = x - y;
            int prevX = 0;
            int prevY = 0;
            if (d > 0) {
                boolean insert = takesInsert(snap, d, k, d);
                int prevK = insert ? k + 1 : k - 1;
                prevX = snap[d + prevK];
                prevY = prevX - prevK;
            }
            while (x > prevX && y > prevY) {
                x--;
                y--;
                map[shift + x] = shift + y;
            }
            x = prevX;
            y = prevY;
        }
    }
}
