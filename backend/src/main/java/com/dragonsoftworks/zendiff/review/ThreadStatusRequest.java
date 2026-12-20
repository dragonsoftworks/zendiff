package com.dragonsoftworks.zendiff.review;

import com.dragonsoftworks.zendiff.shared.provider.ThreadStatus;

import jakarta.validation.constraints.NotNull;

/** The new status of a thread. */
public record ThreadStatusRequest(@NotNull ThreadStatus status) {}
