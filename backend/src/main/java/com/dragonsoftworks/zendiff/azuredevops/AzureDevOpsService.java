package com.dragonsoftworks.zendiff.azuredevops;

import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsClient;
import com.dragonsoftworks.zendiff.shared.provider.Capabilities;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.CredentialKind;
import com.dragonsoftworks.zendiff.shared.provider.CurrentUser;
import com.dragonsoftworks.zendiff.shared.provider.MarkdownFlavor;
import com.dragonsoftworks.zendiff.shared.provider.ProviderGuide;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestProvider;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;
import com.dragonsoftworks.zendiff.shared.provider.ReviewDecision;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;

import java.util.List;

/**
 * Azure DevOps implementation of {@link PullRequestProvider}; makes no database calls and carries
 * no transaction.
 */
@Service
@RequiredArgsConstructor
public class AzureDevOpsService implements PullRequestProvider {

    static final String DISPLAY_NAME = "Azure DevOps";

    /** Threads carry a status, multi-line anchors and suggestions; no pending reviews. */
    static final Capabilities CAPABILITIES =
            new Capabilities(
                    true,
                    true,
                    true,
                    true,
                    List.of(ReviewDecision.values()),
                    false,
                    true,
                    MarkdownFlavor.COMMONMARK,
                    List.of(CredentialKind.PERSONAL_ACCESS_TOKEN));

    /** Cloud organization URL and an on-premises collection URL; one scope: Code. */
    static final ProviderGuide GUIDE =
            new ProviderGuide(
                    List.of(
                            "https://dev.azure.com/your-organization",
                            "https://devops.example.com/tfs/DefaultCollection"),
                    ProviderGuide.SERVER_URL + "/_usersSettings/tokens",
                    List.of("Code (Read & Write)"));

    private final AzureDevOpsClient client;

    @Override
    public ProviderKind kind() {
        return ProviderKind.AZURE_DEVOPS;
    }

    @Override
    public String displayName() {
        return DISPLAY_NAME;
    }

    @Override
    public Capabilities capabilities() {
        return CAPABILITIES;
    }

    @Override
    public ProviderGuide guide() {
        return GUIDE;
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
    public CurrentUser currentUser(ConnectionTarget target, String secret) {
        return client.currentUser(target, secret);
    }
}
