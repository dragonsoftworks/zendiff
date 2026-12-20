package com.dragonsoftworks.zendiff.shared.provider;

import org.jspecify.annotations.Nullable;

/**
 * A reviewer of a pull request with its current decision; {@code isRequired} is null when the
 * provider has no notion of required reviewers.
 */
public record Reviewer(Identity identity, @Nullable Boolean isRequired, ReviewDecision decision) {}
