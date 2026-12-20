package com.dragonsoftworks.zendiff.shared.provider;

import java.util.List;

/** One pull request provider; implementations are Spring beans in their own module. */
public interface PullRequestProvider {

    /** Stable id stored with a connection, for example {@code azure-devops}. */
    String kind();

    /** Name shown in the provider select, for example {@code Azure DevOps}. */
    String displayName();

    /** Checks the secret against the server and project; never throws for a rejected check. */
    ConnectionCheck check(ConnectionTarget target, String secret);

    /** Lists all open pull requests for the target; provider paging stays internal. */
    List<PullRequestSummary> openPullRequests(ConnectionTarget target, String secret);

    /** Returns the authenticated user's stable provider id for the credential. */
    String currentUserId(ConnectionTarget target, String secret);
}
