package com.dragonsoftworks.zendiff.review;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Marks a file viewed (or not) at the object id the user saw. */
public record ViewedRequest(
        @NotBlank @Size(max = 2048) String path,
        @NotBlank @Size(max = 128) String objectId,
        @NotNull Boolean viewed) {}
