package com.dragonsoftworks.zendiff.review;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import org.jspecify.annotations.Nullable;

/** A reply, to the comment {@code parentId} when given. */
public record ReplyRequest(
        @Nullable @Size(max = 128) String parentId, @NotBlank @Size(max = 65536) String body) {}
