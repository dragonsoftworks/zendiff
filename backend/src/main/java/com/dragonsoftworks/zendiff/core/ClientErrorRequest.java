package com.dragonsoftworks.zendiff.core;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** A sanitized error report from the frontend's single ErrorHandler; every string is bounded. */
public record ClientErrorRequest(
        @NotBlank @Size(max = 500) String message,
        @Size(max = 4000) String stack,
        @NotNull @Size(max = 200) String route,
        @NotBlank @Size(max = 50) String appVersion) {}
