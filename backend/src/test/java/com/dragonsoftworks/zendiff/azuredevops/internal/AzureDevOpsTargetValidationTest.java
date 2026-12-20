package com.dragonsoftworks.zendiff.azuredevops.internal;

import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.BASIC_AUTH;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.CLOUD_URL;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.PROJECT;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.SECRET;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.assertRejectedWithoutSecret;

import static org.assertj.core.api.Assertions.assertThat;

import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsHttp.ValidationResult;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/** What a connection target must be before any request carries the credentials. */
class AzureDevOpsTargetValidationTest {

    private static ValidationResult validate(String url, String project) {
        return AzureDevOpsHttp.validate(new ConnectionTarget(url, project), SECRET);
    }

    @Test
    void nullTargetIsRejected() {
        assertRejectedWithoutSecret(
                AzureDevOpsHttp.validate(null, SECRET).rejection(), Outcome.UNREACHABLE);
    }

    @ParameterizedTest
    @ValueSource(
            strings = {
                "https://user:pass@dev.azure.com/org",
                "https://dev.azure.com/org?x=1",
                "https://dev.azure.com/org#top",
                "https://localhost/tfs",
                "https://localhost./tfs",
                "https://tfs.localhost/tfs",
                "https://127.0.0.1/tfs",
                "https://127.1/tfs",
                "https://2130706433/tfs",
                "https://0x7f000001/tfs",
                "https://0x7f.0.0.1/tfs",
                "https://0x7f.0000.0.0x1/tfs",
                "https://0177.0.0.1/tfs",
                "https://017700000001/tfs",
                "https://0.0.0.0/tfs",
                "https://0/tfs",
                "https://0.1/tfs",
                "https://0x0.0x0/tfs",
                "https://169.254.169.254/latest",
                "https://0xa9fea9fe/latest",
                "https://2852039166/latest",
                "https://0251.0376.0251.0376/latest",
                "https://169.254.43518/latest",
                "https://08.0.0.1/tfs",
                "https://[::1]/tfs",
                "https://[fe80::1]/tfs",
                "https://[::]/tfs",
                "https://[::ffff:127.0.0.1]/tfs",
                "https://[::ffff:169.254.169.254]/tfs"
            })
    void urlsThatLeakCredentialsOrPointAtThisMachineAreRejected(String url) {
        assertRejectedWithoutSecret(validate(url, PROJECT).rejection(), Outcome.UNREACHABLE);
    }

    @ParameterizedTest
    @ValueSource(
            strings = {
                "https://10.0.0.5/tfs/DefaultCollection",
                "https://192.168.1.20/tfs",
                "https://tfs.corp.example/tfs/DefaultCollection"
            })
    void onPremisesServersOnPrivateNetworksAreAllowed(String url) {
        assertThat(validate(url, PROJECT).rejection()).isNull();
    }

    @ParameterizedTest
    @ValueSource(strings = {".", "..", "a/b", "a\\b"})
    void projectMustBeOnePathSegment(String project) {
        assertRejectedWithoutSecret(
                validate(CLOUD_URL, project).rejection(), Outcome.PROJECT_NOT_FOUND);
    }

    @Test
    void validatedTargetNeverPrintsTheCredentials() {
        String printed = validate(CLOUD_URL, PROJECT).target().toString();

        assertThat(printed).contains("authHeader=***").doesNotContain(BASIC_AUTH);
        assertThat(printed).doesNotContain(SECRET);
    }

    @ParameterizedTest
    @ValueSource(
            strings = {"", "  ", "repo\u0000x", "repo\nx", "repo\tx", "a\u007fb", ".", "..", "a/b"})
    void unsafeSegmentsAreRejected(String segment) {
        assertThat(AzureDevOpsUriGuard.isSafeSegment(segment)).isFalse();
    }

    @Test
    void plainSegmentIsSafe() {
        assertThat(AzureDevOpsUriGuard.isSafeSegment("Sample Project")).isTrue();
    }
}
