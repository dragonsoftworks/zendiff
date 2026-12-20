package com.dragonsoftworks.zendiff.review;

import com.dragonsoftworks.zendiff.shared.anchoring.Side;
import com.dragonsoftworks.zendiff.shared.provider.AnchorKind;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import org.jspecify.annotations.Nullable;

/** A new thread: where it sits (see {@code ThreadAnchor}) and its first comment. */
public record NewThreadRequest(
        @NotNull AnchorKind kind,
        @Nullable @Size(max = 2048) String path,
        @Nullable Side side,
        @Nullable @Min(1) Integer startLine,
        @Nullable @Min(1) Integer endLine,
        @Nullable @Size(max = 128) String revisionId,
        @Nullable @Size(max = 128) String trackingId,
        @NotBlank @Size(max = 65536) String body) {}
