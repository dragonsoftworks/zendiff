package com.dragonsoftworks.zendiff.azuredevops.internal;

import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.CurrentUser;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;

import lombok.RequiredArgsConstructor;

import java.util.List;

/**
 * Outbound HTTP client facade for Azure DevOps REST APIs (cloud {@code dev.azure.com} and
 * on-premises collection URLs). Never logs credentials or response bodies.
 */
@RequiredArgsConstructor
public class AzureDevOpsClient {

    /**
     * API version for project and Git probes; on-premises servers may require a lower version.
     * {@code _apis/connectionData} omits {@code api-version} because Azure DevOps treats it as
     * unversioned/preview-only across cloud and Server builds.
     */
    public static final String API_VERSION = "7.1";

    private final AzureDevOpsConnectionProbe connectionProbe;
    private final AzureDevOpsPullRequestReader pullRequests;

    /** Verifies token, project existence, and read access to Code (Git repositories). */
    public ConnectionCheck check(ConnectionTarget target, String secret) {
        return connectionProbe.check(target, secret);
    }

    /** Returns the authenticated user from {@code _apis/connectionData}. */
    public CurrentUser currentUser(ConnectionTarget target, String secret) {
        return connectionProbe.currentUser(target, secret);
    }

    /**
     * Lists all active pull requests across the project, paging internally until a short page, with
     * each one's comment count and last activity.
     */
    public List<PullRequestSummary> openPullRequests(ConnectionTarget target, String secret) {
        return pullRequests.openPullRequests(target, secret);
    }
}
