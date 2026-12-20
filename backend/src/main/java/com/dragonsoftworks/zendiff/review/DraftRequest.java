package com.dragonsoftworks.zendiff.review;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Draft text; a blank body deletes the draft. */
public record DraftRequest(@NotNull @Size(max = 65536) String body) {}
