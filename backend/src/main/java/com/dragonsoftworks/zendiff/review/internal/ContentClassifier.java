package com.dragonsoftworks.zendiff.review.internal;

import com.dragonsoftworks.zendiff.review.FileContentKind;
import com.dragonsoftworks.zendiff.review.FileContentResponse;

import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Set;

/** Decides whether file bytes are shown as text, as binary, or are too large to show. */
public final class ContentClassifier {

    static final int MAX_BYTES = 1024 * 1024;
    static final int MAX_LINES = 20_000;
    static final int HARD_CAP_BYTES = 10 * 1024 * 1024;
    static final int NUL_SCAN_BYTES = 8000;

    private static final Set<String> BINARY_EXTENSIONS =
            Set.of(
                    "png", "jpg", "jpeg", "gif", "bmp", "ico", "webp", "tif", "tiff", "pdf", "zip",
                    "gz", "tgz", "tar", "7z", "rar", "jar", "war", "class", "exe", "dll", "so",
                    "dylib", "o", "a", "woff", "woff2", "ttf", "otf", "eot", "mp3", "mp4", "mov",
                    "avi", "wav", "ogg", "wasm", "bin", "dat", "db", "sqlite", "pyc", "psd");

    private ContentClassifier() {}

    /** True when the extension of {@code path} is a known binary one. */
    static boolean binaryExtension(String path) {
        int dot = path.lastIndexOf('.');
        int slash = path.lastIndexOf('/');
        return dot > slash
                && BINARY_EXTENSIONS.contains(path.substring(dot + 1).toLowerCase(Locale.ROOT));
    }

    /**
     * Classifies {@code bytes}; {@code full} lifts the 1 MB and 20,000 line limits, not the cap.
     */
    public static FileContentResponse classify(String path, byte[] bytes, boolean full) {
        int size = bytes.length;
        if (binaryExtension(path) || hasNul(bytes)) {
            return new FileContentResponse(FileContentKind.BINARY, null, size, 0);
        }
        int lines = lineCount(bytes);
        boolean tooLarge =
                size > HARD_CAP_BYTES || !full && (size > MAX_BYTES || lines > MAX_LINES);
        if (tooLarge) {
            return new FileContentResponse(FileContentKind.TOO_LARGE, null, size, lines);
        }
        return new FileContentResponse(
                FileContentKind.TEXT, new String(bytes, StandardCharsets.UTF_8), size, lines);
    }

    private static boolean hasNul(byte[] bytes) {
        int end = Math.min(bytes.length, NUL_SCAN_BYTES);
        for (int i = 0; i < end; i++) {
            if (bytes[i] == 0) {
                return true;
            }
        }
        return false;
    }

    private static int lineCount(byte[] bytes) {
        if (bytes.length == 0) {
            return 0;
        }
        int lines = 0;
        for (byte b : bytes) {
            if (b == '\n') {
                lines++;
            }
        }
        return bytes[bytes.length - 1] == '\n' ? lines : lines + 1;
    }
}
