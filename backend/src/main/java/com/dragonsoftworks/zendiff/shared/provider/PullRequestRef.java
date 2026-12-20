package com.dragonsoftworks.zendiff.shared.provider;

/** Names one pull request: the provider's repository id and the pull request id. */
public record PullRequestRef(String repositoryId, long id) {}
