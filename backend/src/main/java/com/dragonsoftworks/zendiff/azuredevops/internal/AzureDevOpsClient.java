package com.dragonsoftworks.zendiff.azuredevops.internal;

import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestSummary;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.client.ClientHttpResponse;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.util.UriComponentsBuilder;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

/**
 * Outbound HTTP client for Azure DevOps REST APIs (cloud {@code dev.azure.com} and on-premises
 * collection URLs). Never logs credentials or response bodies.
 */
@Slf4j
@RequiredArgsConstructor
public class AzureDevOpsClient {

    /**
     * API version for project and Git probes; on-premises servers may require a lower version.
     * {@code _apis/connectionData} omits {@code api-version} because Azure DevOps treats it as
     * unversioned/preview-only across cloud and Server builds.
     */
    public static final String API_VERSION = "7.1";

    static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(10);
    static final Duration READ_TIMEOUT = Duration.ofSeconds(30);
    static final int PAGE_SIZE = 100;
    static final int MAX_PAGES = 100;

    private static final int MAX_BODY_BYTES = 256 * 1024;
    private static final int MAX_LIST_BODY_BYTES = 4 * 1024 * 1024;
    private static final int HTML_SNIFF_CHARS = 64;
    private static final String ANONYMOUS_USER_ID = "00000000-0000-0000-0000-000000000000";
    private static final String ANONYMOUS_DISPLAY_NAME = "Anonymous";
    private static final String HEADS_PREFIX = "refs/heads/";

    private final RestClient restClient;
    private final JsonMapper json;

    static RestClient defaultRestClient() {
        HttpClient httpClient = // NOPMD: owned by JdkClientHttpRequestFactory for the app lifetime
                HttpClient.newBuilder()
                        .connectTimeout(CONNECT_TIMEOUT)
                        // Redirects on API calls lead to sign-in pages; never forward Basic auth.
                        .followRedirects(HttpClient.Redirect.NEVER)
                        .build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(httpClient);
        factory.setReadTimeout(READ_TIMEOUT);
        return RestClient.builder().requestFactory(factory).build();
    }

    /** Verifies token, project existence, and read access to Code (Git repositories). */
    public ConnectionCheck check(ConnectionTarget target, String secret) {
        ValidationResult validation = validate(target, secret);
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

    /** Returns the authenticated user's id from {@code _apis/connectionData}. */
    public String currentUserId(ConnectionTarget target, String secret) {
        ValidatedTarget valid = requireValid(target, secret);
        AuthUserResult result = fetchAuthenticatedUser(valid);
        if (result.rejection() != null) {
            throw toFailure(result.rejection());
        }
        return result.user().id();
    }

    /** Lists all active pull requests across the project, paging internally until a short page. */
    public List<PullRequestSummary> openPullRequests(ConnectionTarget target, String secret) {
        return openPullRequests(target, secret, PAGE_SIZE, MAX_PAGES);
    }

    List<PullRequestSummary> openPullRequests(
            ConnectionTarget target, String secret, int pageSize, int maxPages) {
        ValidatedTarget valid = requireValid(target, secret);
        List<PullRequestSummary> all = new ArrayList<>();
        int skip = 0;
        for (int page = 0; page < maxPages; page++) {
            List<PullRequestSummary> items = fetchPullRequestPage(valid, pageSize, skip);
            all.addAll(items);
            if (items.size() < pageSize) {
                return List.copyOf(all);
            }
            skip += items.size();
        }
        throw new ProviderFailure(Outcome.UNREACHABLE, "too many pull request pages");
    }

    private ValidatedTarget requireValid(ConnectionTarget target, String secret) {
        ValidationResult validation = validate(target, secret);
        if (validation.rejection() != null) {
            throw toFailure(validation.rejection());
        }
        return validation.target();
    }

    private static ValidationResult validate(ConnectionTarget target, String secret) {
        if (target == null || target.serverUrl() == null || target.serverUrl().isBlank()) {
            return ValidationResult.fail(Outcome.UNREACHABLE, "missing server URL");
        }
        if (target.project() == null || target.project().isBlank()) {
            return ValidationResult.fail(Outcome.PROJECT_NOT_FOUND, "missing project");
        }
        if (secret == null || secret.isBlank()) {
            return ValidationResult.fail(Outcome.UNAUTHORIZED, "missing token");
        }
        String base = target.serverUrl().trim().replaceAll("/+$", "");
        Optional<URI> parsedBase = parseBaseUri(base);
        if (parsedBase.isEmpty()) {
            return ValidationResult.fail(Outcome.UNREACHABLE, "invalid server URL");
        }
        return new ValidationResult(
                new ValidatedTarget(
                        base,
                        target.project().trim(),
                        parsedBase.get().getHost(),
                        basicAuthHeader(secret)),
                null);
    }

    private AuthUserResult fetchAuthenticatedUser(ValidatedTarget target) {
        URI uri =
                UriComponentsBuilder.fromUriString(target.base())
                        .pathSegment("_apis", "connectionData")
                        .build()
                        .encode()
                        .toUri();
        ProbeResult result =
                executeGet(
                        uri,
                        target.host(),
                        target.authHeader(),
                        "connectionData",
                        false,
                        MAX_BODY_BYTES);
        if (result.rejection() != null) {
            return new AuthUserResult(null, result.rejection());
        }
        return parseAuthenticatedUser(result.body(), target.host());
    }

    private List<PullRequestSummary> fetchPullRequestPage(
            ValidatedTarget target, int pageSize, int skip) {
        URI uri =
                UriComponentsBuilder.fromUriString(target.base())
                        .pathSegment(target.project(), "_apis", "git", "pullrequests")
                        .queryParam("searchCriteria.status", "active")
                        .queryParam("$top", pageSize)
                        .queryParam("$skip", skip)
                        .queryParam("api-version", API_VERSION)
                        .build()
                        .encode()
                        .toUri();
        ProbeResult result =
                executeGet(
                        uri,
                        target.host(),
                        target.authHeader(),
                        "pull requests",
                        true,
                        MAX_LIST_BODY_BYTES);
        if (result.rejection() != null) {
            throw toFailure(result.rejection());
        }
        return parsePullRequests(result.body(), target.base(), target.project(), target.host());
    }

    private List<PullRequestSummary> parsePullRequests(
            String body, String base, String project, String host) {
        PullRequestList list;
        try {
            list = json.readValue(body, PullRequestList.class);
        } catch (JacksonException e) {
            log.debug("Azure DevOps pull requests response was not valid JSON on {}", host);
            throw new ProviderFailure(Outcome.UNREACHABLE, "invalid pull requests JSON", e);
        }
        if (list == null || list.value() == null) {
            throw new ProviderFailure(Outcome.UNREACHABLE, "invalid pull requests JSON");
        }
        return list.value().stream().map(pr -> toSummary(pr, base, project)).toList();
    }

    private static PullRequestSummary toSummary(AdoPullRequest pr, String base, String project) {
        if (pr.creationDate() == null) {
            throw new ProviderFailure(
                    Outcome.UNREACHABLE, "missing creationDate in pull request response");
        }
        String repo = Optional.ofNullable(pr.repository()).map(AdoRepository::name).orElse("");
        String author =
                Optional.ofNullable(pr.createdBy()).map(AdoIdentity::displayName).orElse("");
        String authorId = Optional.ofNullable(pr.createdBy()).map(AdoIdentity::id).orElse("");
        return new PullRequestSummary(
                pr.pullRequestId(),
                Optional.ofNullable(pr.title()).orElse(""),
                Boolean.TRUE.equals(pr.isDraft()),
                repo,
                author,
                authorId,
                stripBranchPrefix(pr.sourceRefName()),
                stripBranchPrefix(pr.targetRefName()),
                pr.creationDate(),
                webUrl(base, project, repo, pr.pullRequestId()));
    }

    private static String stripBranchPrefix(String ref) {
        if (ref == null) {
            return "";
        }
        return ref.startsWith(HEADS_PREFIX) ? ref.substring(HEADS_PREFIX.length()) : ref;
    }

    private static String webUrl(String base, String project, String repo, long id) {
        return UriComponentsBuilder.fromUriString(base)
                .pathSegment(project, "_git", repo, "pullrequest", String.valueOf(id))
                .build()
                .encode()
                .toUriString();
    }

    private Optional<ConnectionCheck> probeProject(ValidatedTarget target) {
        URI uri =
                UriComponentsBuilder.fromUriString(target.base())
                        .pathSegment("_apis", "projects", target.project())
                        .queryParam("api-version", API_VERSION)
                        .build()
                        .encode()
                        .toUri();
        return executeGet(uri, target.host(), target.authHeader(), "project", true, MAX_BODY_BYTES)
                .failure();
    }

    private Optional<ConnectionCheck> probeCode(ValidatedTarget target) {
        URI uri =
                UriComponentsBuilder.fromUriString(target.base())
                        .pathSegment(target.project(), "_apis", "git", "repositories")
                        .queryParam("$top", 1)
                        .queryParam("api-version", API_VERSION)
                        .build()
                        .encode()
                        .toUri();
        return executeGet(
                        uri, target.host(), target.authHeader(), "code probe", true, MAX_BODY_BYTES)
                .failure();
    }

    private ProbeResult executeGet(
            URI uri,
            String host,
            String authHeader,
            String step,
            boolean projectMissingIs404,
            int maxBodyBytes) {
        try {
            RawResponse response =
                    restClient
                            .get()
                            .uri(uri)
                            .header(HttpHeaders.AUTHORIZATION, authHeader)
                            .accept(MediaType.APPLICATION_JSON)
                            .exchange((req, res) ->
                                    readResponse(res.getStatusCode().value(), res, maxBodyBytes));
            Optional<ConnectionCheck> failure = classify(response, step, projectMissingIs404);
            failure.ifPresent(check ->
                    log.debug(
                            "Azure DevOps call failed at {} on {}: {} ({})",
                            step,
                            host,
                            check.outcome(),
                            check.detail()));
            return failure.isPresent()
                    ? new ProbeResult(null, failure.get())
                    : new ProbeResult(response.body(), null);
        } catch (RestClientException | IllegalArgumentException e) {
            log.debug(
                    "Azure DevOps transport error at {} on {}: {}",
                    step,
                    host,
                    e.getClass().getSimpleName());
            return new ProbeResult(
                    null,
                    new ConnectionCheck(
                            Outcome.UNREACHABLE,
                            step + " failed: " + e.getClass().getSimpleName()));
        }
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
        log.debug(
                "Azure DevOps connectionData authenticated user id={} on {}",
                user.get().id(),
                host);
        return new AuthUserResult(user.get(), null);
    }

    private static ProviderFailure toFailure(ConnectionCheck check) {
        return new ProviderFailure(check.outcome(), check.detail());
    }

    private static Optional<ConnectionCheck> classify(
            RawResponse response, String step, boolean projectMissingIs404) {
        int status = response.status();
        if (status == 401 || status == 203 || (status >= 300 && status < 400)) {
            return Optional.of(
                    new ConnectionCheck(Outcome.UNAUTHORIZED, "http " + status + " on " + step));
        }
        if (status == 403) {
            return Optional.of(new ConnectionCheck(Outcome.MISSING_SCOPE, "http 403 on " + step));
        }
        if (status == 404) {
            Outcome outcome = projectMissingIs404 ? Outcome.PROJECT_NOT_FOUND : Outcome.UNREACHABLE;
            return Optional.of(new ConnectionCheck(outcome, "http 404 on " + step));
        }
        if (status < 200 || status >= 300) {
            return Optional.of(
                    new ConnectionCheck(Outcome.UNREACHABLE, "http " + status + " on " + step));
        }
        if (isHtml(response.contentType(), response.body())) {
            return Optional.of(
                    new ConnectionCheck(Outcome.UNAUTHORIZED, "html login page on " + step));
        }
        return Optional.empty();
    }

    private static RawResponse readResponse(
            int status, ClientHttpResponse response, int maxBodyBytes) throws IOException {
        MediaType contentType = response.getHeaders().getContentType();
        try (InputStream body = response.getBody()) {
            byte[] bytes = body.readNBytes(maxBodyBytes);
            return new RawResponse(status, contentType, new String(bytes, StandardCharsets.UTF_8));
        }
    }

    private static boolean isHtml(MediaType contentType, String body) {
        if (contentType != null
                && (MediaType.TEXT_HTML.isCompatibleWith(contentType)
                        || MediaType.APPLICATION_XHTML_XML.isCompatibleWith(contentType))) {
            return true;
        }
        String trimmed = body.stripLeading();
        String prefix =
                trimmed.length() > HTML_SNIFF_CHARS
                        ? trimmed.substring(0, HTML_SNIFF_CHARS)
                        : trimmed;
        String lower = prefix.toLowerCase(Locale.ROOT);
        return lower.startsWith("<!doctype html") || lower.startsWith("<html");
    }

    private static boolean isAnonymous(AuthenticatedUser user) {
        return ANONYMOUS_USER_ID.equals(user.id())
                || ANONYMOUS_DISPLAY_NAME.equalsIgnoreCase(user.providerDisplayName());
    }

    private static Optional<URI> parseBaseUri(String base) {
        try {
            URI uri = URI.create(base);
            String scheme = uri.getScheme();
            String host = uri.getHost();
            boolean validScheme =
                    "https".equalsIgnoreCase(scheme) || "http".equalsIgnoreCase(scheme);
            return validScheme && host != null && !host.isBlank()
                    ? Optional.of(uri)
                    : Optional.empty();
        } catch (IllegalArgumentException e) {
            return Optional.empty();
        }
    }

    private static String basicAuthHeader(String secret) {
        String credentials = ":" + secret;
        return "Basic "
                + Base64.getEncoder().encodeToString(credentials.getBytes(StandardCharsets.UTF_8));
    }

    private record ValidatedTarget(String base, String project, String host, String authHeader) {}

    private record ValidationResult(ValidatedTarget target, ConnectionCheck rejection) {
        static ValidationResult fail(Outcome outcome, String detail) {
            return new ValidationResult(null, new ConnectionCheck(outcome, detail));
        }
    }

    private record RawResponse(int status, MediaType contentType, String body) {}

    private record ProbeResult(String body, ConnectionCheck rejection) {
        Optional<ConnectionCheck> failure() {
            return Optional.ofNullable(rejection);
        }
    }

    private record AuthUserResult(AuthenticatedUser user, ConnectionCheck rejection) {
        Optional<ConnectionCheck> failure() {
            return Optional.ofNullable(rejection);
        }
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record ConnectionData(AuthenticatedUser authenticatedUser) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record AuthenticatedUser(String id, String providerDisplayName) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record PullRequestList(List<AdoPullRequest> value) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record AdoPullRequest(
            long pullRequestId,
            String title,
            Boolean isDraft,
            AdoRepository repository,
            AdoIdentity createdBy,
            String sourceRefName,
            String targetRefName,
            Instant creationDate) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record AdoRepository(String name) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record AdoIdentity(String id, String displayName) {}
}
