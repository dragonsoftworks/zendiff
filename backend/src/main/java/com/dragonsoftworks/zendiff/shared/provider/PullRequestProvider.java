package com.dragonsoftworks.zendiff.shared.provider;

import java.util.List;

/** One pull request provider; implementations are Spring beans in their own module. */
public interface PullRequestProvider {

    /** The kind stored with a connection. */
    ProviderKind kind();

    /** Name shown in the provider select, for example {@code Azure DevOps}. */
    String displayName();

    /** What this provider supports, including the ways it accepts a credential. */
    Capabilities capabilities();

    /** Example URLs, token page and scope names for the connection form and scope errors. */
    ProviderGuide guide();

    /** Checks the secret against the server and project; never throws for a rejected check. */
    ConnectionCheck check(ConnectionTarget target, String secret);

    /** Lists all open pull requests for the target; provider paging stays internal. */
    List<PullRequestSummary> openPullRequests(ConnectionTarget target, String secret);

    /** Returns the authenticated user and its group ids for the credential. */
    CurrentUser currentUser(ConnectionTarget target, String secret);
}
