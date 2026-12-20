package com.dragonsoftworks.zendiff.azuredevops.internal;

import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsHttp.ValidatedTarget;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.ContentKey;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestRef;

import lombok.RequiredArgsConstructor;

import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Fetches raw file bytes: the blob by object id when known (upper-case ids are lower-cased), else
 * the file by path at the commit. The body is capped at the review module's hard cap (10 MB).
 */
@RequiredArgsConstructor
class AzureDevOpsContentReader {

    static final int MAX_CONTENT_BYTES = 10 * 1024 * 1024;

    private static final Pattern HEX = Pattern.compile("[0-9a-fA-F]{4,64}");

    private final AzureDevOpsHttp http;

    byte[] content(ConnectionTarget target, String secret, PullRequestRef ref, ContentKey key) {
        ValidatedTarget valid = AzureDevOpsHttp.requireValid(target, secret);
        if (!AzureDevOpsHttp.isSafeSegment(ref.repositoryId())) {
            throw new ProviderFailure(Outcome.UNREACHABLE, "invalid repository id");
        }
        String repo = ref.repositoryId();
        if (key.objectId() != null) {
            if (!HEX.matcher(key.objectId()).matches()) {
                throw new ProviderFailure(Outcome.UNREACHABLE, "invalid object id");
            }
            String id = key.objectId().toLowerCase(Locale.ROOT);
            return http.bytes(
                    valid,
                    "file content",
                    api ->
                            api.blob(
                                    valid.uriFactory(),
                                    valid.project(),
                                    repo,
                                    id,
                                    AzureDevOpsClient.API_VERSION,
                                    valid.authHeader(),
                                    MAX_CONTENT_BYTES));
        }
        if (key.path().isBlank() || !HEX.matcher(key.commitSha()).matches()) {
            throw new ProviderFailure(Outcome.UNREACHABLE, "invalid content key");
        }
        return http.bytes(
                valid,
                "file content",
                api ->
                        api.item(
                                valid.uriFactory(),
                                valid.project(),
                                repo,
                                key.path(),
                                key.commitSha(),
                                AzureDevOpsClient.API_VERSION,
                                valid.authHeader(),
                                MAX_CONTENT_BYTES));
    }
}
