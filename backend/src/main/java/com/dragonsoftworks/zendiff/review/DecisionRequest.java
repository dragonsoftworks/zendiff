package com.dragonsoftworks.zendiff.review;

import com.dragonsoftworks.zendiff.shared.provider.ReviewDecision;

import jakarta.validation.constraints.NotNull;

/** The current user's decision; it must be one of the provider's decision options. */
public record DecisionRequest(@NotNull ReviewDecision decision) {}
