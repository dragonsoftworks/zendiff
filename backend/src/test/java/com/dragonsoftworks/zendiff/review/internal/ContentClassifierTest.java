package com.dragonsoftworks.zendiff.review.internal;

import static org.assertj.core.api.Assertions.assertThat;

import com.dragonsoftworks.zendiff.review.FileContentKind;
import com.dragonsoftworks.zendiff.review.FileContentResponse;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;

class ContentClassifierTest {

    private static final byte FILLER = 'a';

    private static byte[] text(String s) {
        return s.getBytes(StandardCharsets.UTF_8);
    }

    @Test
    void smallTextIsText() {
        FileContentResponse r = ContentClassifier.classify("a.ts", text("a\nb\n"), false);

        assertThat(r.kind()).isEqualTo(FileContentKind.TEXT);
        assertThat(r.text()).isEqualTo("a\nb\n");
        assertThat(r.lineCount()).isEqualTo(2);
        assertThat(r.sizeBytes()).isEqualTo(4);
    }

    @Test
    void lastLineWithoutNewlineCounts() {
        assertThat(ContentClassifier.classify("a.txt", text("a\nb"), false).lineCount())
                .isEqualTo(2);
        assertThat(ContentClassifier.classify("a.txt", new byte[0], false).lineCount()).isZero();
    }

    @Test
    void knownBinaryExtensionIsBinaryEvenWhenTextual() {
        FileContentResponse r = ContentClassifier.classify("img/Logo.PNG", text("plain"), false);

        assertThat(r.kind()).isEqualTo(FileContentKind.BINARY);
        assertThat(r.text()).isNull();
        assertThat(r.lineCount()).isZero();
    }

    @Test
    void dotInFolderIsNotAnExtension() {
        assertThat(ContentClassifier.classify("v1.png/readme", text("x"), false).kind())
                .isEqualTo(FileContentKind.TEXT);
    }

    @Test
    void nulInFirst8000BytesIsBinary() {
        byte[] bytes = new byte[8000];
        Arrays.fill(bytes, FILLER);
        bytes[7999] = 0;

        assertThat(ContentClassifier.classify("data", bytes, false).kind())
                .isEqualTo(FileContentKind.BINARY);
    }

    @Test
    void nulAfter8000BytesIsNotLooked() {
        byte[] bytes = new byte[8001];
        Arrays.fill(bytes, FILLER);
        bytes[8000] = 0;

        assertThat(ContentClassifier.classify("data", bytes, false).kind())
                .isEqualTo(FileContentKind.TEXT);
    }

    @Test
    void exactlyOneMegabyteIsText() {
        byte[] bytes = new byte[ContentClassifier.MAX_BYTES];
        Arrays.fill(bytes, FILLER);

        assertThat(ContentClassifier.classify("a.txt", bytes, false).kind())
                .isEqualTo(FileContentKind.TEXT);
    }

    @Test
    void overOneMegabyteIsTooLargeUnlessFull() {
        byte[] bytes = new byte[ContentClassifier.MAX_BYTES + 1];
        Arrays.fill(bytes, FILLER);

        FileContentResponse limited = ContentClassifier.classify("a.txt", bytes, false);

        assertThat(limited.kind()).isEqualTo(FileContentKind.TOO_LARGE);
        assertThat(limited.text()).isNull();
        assertThat(limited.sizeBytes()).isEqualTo(bytes.length);
        assertThat(ContentClassifier.classify("a.txt", bytes, true).kind())
                .isEqualTo(FileContentKind.TEXT);
    }

    @Test
    void over20000LinesIsTooLargeUnlessFull() {
        byte[] atLimit = text("\n".repeat(ContentClassifier.MAX_LINES));
        byte[] over = text("\n".repeat(ContentClassifier.MAX_LINES + 1));

        assertThat(ContentClassifier.classify("a.txt", atLimit, false).kind())
                .isEqualTo(FileContentKind.TEXT);
        FileContentResponse limited = ContentClassifier.classify("a.txt", over, false);
        assertThat(limited.kind()).isEqualTo(FileContentKind.TOO_LARGE);
        assertThat(limited.lineCount()).isEqualTo(ContentClassifier.MAX_LINES + 1);
        assertThat(ContentClassifier.classify("a.txt", over, true).kind())
                .isEqualTo(FileContentKind.TEXT);
    }

    @Test
    void hardCapStaysTooLargeEvenWhenFull() {
        byte[] bytes = new byte[ContentClassifier.HARD_CAP_BYTES + 1];
        Arrays.fill(bytes, FILLER);

        assertThat(ContentClassifier.classify("a.txt", bytes, true).kind())
                .isEqualTo(FileContentKind.TOO_LARGE);
    }
}
