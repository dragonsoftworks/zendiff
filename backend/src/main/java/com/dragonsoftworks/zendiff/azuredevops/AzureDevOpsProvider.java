package com.dragonsoftworks.zendiff.azuredevops;

import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsClient;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProvider;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;

import java.util.List;

/**
 * Azure DevOps implementation of {@link PullRequestProvider}; makes no database calls and carries
 * no transaction.
 */
@Service
@RequiredArgsConstructor
public class AzureDevOpsProvider implements PullRequestProvider {

    static final String KIND = "azure-devops";
    static final String DISPLAY_NAME = "Azure DevOps";

    private final AzureDevOpsClient client;

    @Override
    public String kind() {
        return KIND;
    }

    @Override
    public String displayName() {
        return DISPLAY_NAME;
    }

    @Override
    public ConnectionCheck check(ConnectionTarget target, String secret) {
        return client.check(target, secret);
    }

    @Override
    public List<PullRequestSummary> openPullRequests(ConnectionTarget target, String secret) {
        return client.openPullRequests(target, secret);
    }

    @Override
    public String currentUserId(ConnectionTarget target, String secret) {
        return client.currentUserId(target, secret);
    }
}
