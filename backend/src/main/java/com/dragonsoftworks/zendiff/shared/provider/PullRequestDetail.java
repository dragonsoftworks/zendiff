package com.dragonsoftworks.zendiff.shared.provider;

/** A pull request with its full markdown description (list rows carry a truncated one). */
public record PullRequestDetail(PullRequestSummary summary, String description) {}
