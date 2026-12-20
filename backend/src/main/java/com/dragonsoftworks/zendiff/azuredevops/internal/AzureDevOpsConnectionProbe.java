package com.dragonsoftworks.zendiff.azuredevops.internal;

import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsHttp.ProbeResult;
import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsHttp.ValidatedTarget;
import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsHttp.ValidationResult;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.CurrentUser;
import com.dragonsoftworks.zendiff.shared.provider.Identity;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

import java.util.List;
import java.util.Optional;

/** Runs Azure DevOps connection check probes and resolves the authenticated user. */
@Slf4j
@RequiredArgsConstructor
class AzureDevOpsConnectionProbe {

    private static final String ANONYMOUS_USER_ID = "00000000-0000-0000-0000-000000000000";
    private static final String ANONYMOUS_DISPLAY_NAME = "Anonymous";

    private final AzureDevOpsHttp http;
    private final JsonMapper json;

    ConnectionCheck check(ConnectionTarget target, String secret) {
        ValidationResult validation = AzureDevOpsHttp.validate(target, secret);
        if (validation.rejection() != null) {
            return validation.rejection();
        }
        ValidatedTarget valid = validation.target();
        Optional<ConnectionCheck> failure =
                fetchAuthenticatedUser(valid)
                        .failure()
                        .or(() -> probeProject(valid))
                        .or(() -> probeCode(valid));
        return failure.orElseGet(ConnectionCheck::ok);
    }

    /**
     * The authenticated user from {@code _apis/connectionData}. Group ids stay empty: listing
     * memberships needs the Graph API, on a different host for cloud organizations.
     */
    CurrentUser currentUser(ConnectionTarget target, String secret) {
        ValidatedTarget valid = AzureDevOpsHttp.requireValid(target, secret);
        AuthUserResult result = fetchAuthenticatedUser(valid);
        if (result.rejection() != null) {
            throw AzureDevOpsHttp.toFailure(result.rejection());
        }
        AuthenticatedUser user = result.user();
        String name =
                Optional.ofNullable(user.customDisplayName())
                        .filter(n -> !n.isBlank())
                        .or(() -> Optional.ofNullable(user.providerDisplayName()))
                        .orElse("");
        return new CurrentUser(new Identity(user.id(), name, false), List.of());
    }

    private AuthUserResult fetchAuthenticatedUser(ValidatedTarget target) {
        ProbeResult result =
                http.execute(
                        target,
                        "connectionData",
                        Outcome.UNREACHABLE,
                        api ->
                                api.connectionData(
                                        target.uriFactory(),
                                        target.authHeader(),
                                        AzureDevOpsHttp.MAX_BODY_BYTES));
        if (result.rejection() != null) {
            return new AuthUserResult(null, result.rejection());
        }
        return parseAuthenticatedUser(result.body(), target.host());
    }

    private Optional<ConnectionCheck> probeProject(ValidatedTarget target) {
        return http.execute(
                        target,
                        "project",
                        Outcome.PROJECT_NOT_FOUND,
                        api ->
                                api.project(
                                        target.uriFactory(),
                                        target.project(),
                                        AzureDevOpsClient.API_VERSION,
                                        target.authHeader(),
                                        AzureDevOpsHttp.MAX_BODY_BYTES))
                .failure();
    }

    private Optional<ConnectionCheck> probeCode(ValidatedTarget target) {
        return http.execute(
                        target,
                        "code probe",
                        Outcome.PROJECT_NOT_FOUND,
                        api ->
                                api.repositories(
                                        target.uriFactory(),
                                        target.project(),
                                        1,
                                        AzureDevOpsClient.API_VERSION,
                                        target.authHeader(),
                                        AzureDevOpsHttp.MAX_BODY_BYTES))
                .failure();
    }

    private AuthUserResult parseAuthenticatedUser(String body, String host) {
        ConnectionData data;
        try {
            data = json.readValue(body, ConnectionData.class);
        } catch (JacksonException e) {
            log.debug("Azure DevOps connectionData was not valid JSON on {}", host);
            return new AuthUserResult(
                    null, new ConnectionCheck(Outcome.UNREACHABLE, "invalid connectionData JSON"));
        }
        Optional<AuthenticatedUser> user =
                Optional.ofNullable(data)
                        .map(ConnectionData::authenticatedUser)
                        .filter(u -> u.id() != null && !u.id().isBlank());
        if (user.isEmpty()) {
            return new AuthUserResult(
                    null, new ConnectionCheck(Outcome.UNAUTHORIZED, "missing authenticatedUser"));
        }
        if (isAnonymous(user.get())) {
            log.debug("Azure DevOps connectionData returned anonymous identity on {}", host);
            return new AuthUserResult(
                    null, new ConnectionCheck(Outcome.UNAUTHORIZED, "anonymous identity"));
        }
        log.debug("Azure DevOps connectionData authenticated on {}", host);
        return new AuthUserResult(user.get(), null);
    }

    private static boolean isAnonymous(AuthenticatedUser user) {
        return ANONYMOUS_USER_ID.equals(user.id())
                || ANONYMOUS_DISPLAY_NAME.equalsIgnoreCase(user.providerDisplayName());
    }

    private record AuthUserResult(AuthenticatedUser user, ConnectionCheck rejection) {
        Optional<ConnectionCheck> failure() {
            return Optional.ofNullable(rejection);
        }
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record ConnectionData(AuthenticatedUser authenticatedUser) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record AuthenticatedUser(
            String id, String providerDisplayName, String customDisplayName) {}
}
