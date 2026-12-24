package com.dragonsoftworks.zendiff.azuredevops.internal;

import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsHttp.ProbeResult;
import com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsHttp.ValidatedTarget;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.ProjectSummary;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import lombok.RequiredArgsConstructor;

import org.springframework.http.ResponseEntity;

import tools.jackson.databind.json.JsonMapper;

import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

/** Pages {@code _apis/projects} by the {@code x-ms-continuationtoken} header. */
@RequiredArgsConstructor
class AzureDevOpsProjectReader {

    static final String CONTINUATION_HEADER = "x-ms-continuationtoken";

    private static final int PAGE_SIZE = 100;
    private static final int MAX_PAGES = 50;
    private static final String WELL_FORMED = "wellFormed";

    private final AzureDevOpsHttp http;
    private final JsonMapper json;

    /** All visible projects, deduplicated by id, sorted by name; half-created ones are skipped. */
    List<ProjectSummary> projects(ConnectionTarget target, String secret) {
        ValidatedTarget valid = AzureDevOpsHttp.requireValidServer(target, secret);
        Map<String, ProjectSummary> all = new LinkedHashMap<>();
        String token = null;
        for (int page = 0; page < MAX_PAGES; page++) {
            AtomicReference<String> next = new AtomicReference<>();
            String body = fetch(valid, token, next);
            ProjectList list = AzureDevOpsHttp.parse(json, body, ProjectList.class, "projects");
            if (list.value() == null) {
                throw new ProviderFailure(Outcome.UNREACHABLE, "invalid projects JSON");
            }
            list.value().stream()
                    .filter(p -> p != null && p.id() != null && p.name() != null)
                    .filter(p -> p.state() == null || WELL_FORMED.equalsIgnoreCase(p.state()))
                    .forEach(p -> all.putIfAbsent(p.id(), new ProjectSummary(p.id(), p.name())));
            String following = next.get();
            if (following == null || following.isBlank()) {
                return all.values().stream()
                        .sorted(
                                Comparator.comparing(
                                                ProjectSummary::name, String.CASE_INSENSITIVE_ORDER)
                                        .thenComparing(ProjectSummary::name))
                        .toList();
            }
            if (following.equals(token)) {
                throw new ProviderFailure(Outcome.UNREACHABLE, "project page repeated");
            }
            token = following;
        }
        throw new ProviderFailure(Outcome.UNREACHABLE, "too many project pages");
    }

    private String fetch(ValidatedTarget target, String token, AtomicReference<String> next) {
        ProbeResult result =
                http.execute(
                        target,
                        "projects",
                        Outcome.UNREACHABLE,
                        api -> {
                            ResponseEntity<byte[]> entity =
                                    token == null
                                            ? api.projects(
                                                    target.uriFactory(),
                                                    PAGE_SIZE,
                                                    AzureDevOpsClient.API_VERSION,
                                                    target.authHeader(),
                                                    AzureDevOpsHttp.MAX_LIST_BODY_BYTES)
                                            : api.projectsPage(
                                                    target.uriFactory(),
                                                    PAGE_SIZE,
                                                    token,
                                                    AzureDevOpsClient.API_VERSION,
                                                    target.authHeader(),
                                                    AzureDevOpsHttp.MAX_LIST_BODY_BYTES);
                            next.set(entity.getHeaders().getFirst(CONTINUATION_HEADER));
                            return entity;
                        });
        if (result.rejection() != null) {
            throw AzureDevOpsHttp.toFailure(result.rejection());
        }
        return result.body();
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record ProjectList(List<AdoProject> value) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record AdoProject(String id, String name, String state) {}
}
