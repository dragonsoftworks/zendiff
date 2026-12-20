package com.dragonsoftworks.zendiff.shared.provider;

import java.util.List;

/**
 * What a provider supports; the UI hides every feature whose flag is off. {@code decisionOptions}
 * lists the decisions a reviewer may submit; {@code credentialKinds} drives the connection form.
 */
public record Capabilities(
        boolean threadStatus,
        boolean multiLineAnchor,
        boolean suggestions,
        boolean reviewerFilter,
        List<ReviewDecision> decisionOptions,
        boolean stagedReviews,
        boolean reactions,
        MarkdownFlavor markdownFlavor,
        List<CredentialKind> credentialKinds) {

    public Capabilities {
        decisionOptions = List.copyOf(decisionOptions);
        credentialKinds = List.copyOf(credentialKinds);
    }
}
