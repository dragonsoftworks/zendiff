package com.dragonsoftworks.zendiff.azuredevops.internal;

import org.springframework.core.io.ClassPathResource;

import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The demo data set behind {@code make demo}: two Azure DevOps projects with their pull requests,
 * read from {@code testdata/demo} (see its README) and served in the shapes of the REST API. It is
 * separate from the {@code azuredevops/} fixtures that the unit tests pin.
 */
public final class DemoWorld {

    private static final String ROOT = "demo/";
    private static final Pattern RELATIVE_DATE = Pattern.compile("\"now-(P[^\"]+)\"");
    private static final int LIST_DESCRIPTION_CHARS = 400;

    private final JsonMapper json = JsonMapper.builder().build();
    private final Instant now = Instant.now();
    private final Map<String, DemoProject> projects = new LinkedHashMap<>();
    private final Map<String, byte[]> blobs = new HashMap<>();

    /** One Azure DevOps project of the demo with its repositories and pull requests. */
    public record DemoProject(
            String organization,
            String name,
            String id,
            String repositoriesJson,
            String projectJson,
            List<DemoPullRequest> pullRequests) {

        Optional<DemoPullRequest> pullRequest(long id) {
            return pullRequests.stream().filter(pr -> pr.id() == id).findFirst();
        }
    }

    /** The responses of one pull request: detail, list row, threads, iterations and changes. */
    record DemoPullRequest(
            long id,
            String detailJson,
            String listJson,
            String threadsJson,
            String iterationsJson,
            Map<String, String> changesByIteration,
            Set<String> baseCommits,
            Map<String, byte[]> before,
            Map<String, byte[]> after) {}

    private record ChangeSpec(
            int id,
            String type,
            String path,
            String originalPath,
            List<Integer> iterations,
            Boolean skipped) {}

    private record ProjectFile(
            String organization,
            String name,
            String id,
            List<Map<String, String>> repositories,
            List<Long> pullRequests) {}

    public DemoWorld() {
        try {
            String[] slugs = json.readValue(text(ROOT + "index.json"), String[].class);
            for (String slug : slugs) {
                DemoProject project = load(slug);
                projects.put(project.name(), project);
            }
        } catch (IOException e) {
            throw new UncheckedIOException("Demo data is missing or unreadable", e);
        }
    }

    public List<DemoProject> projects() {
        return List.copyOf(projects.values());
    }

    Optional<DemoProject> project(String name) {
        return Optional.ofNullable(projects.get(name));
    }

    Optional<byte[]> blob(String objectId) {
        return Optional.ofNullable(blobs.get(objectId.toLowerCase(Locale.ROOT)));
    }

    /** All project descriptions as one {@code _apis/projects} page. */
    String projectsJson() {
        return "{\"count\":"
                + projects.size()
                + ",\"value\":["
                + String.join(",", projects.values().stream().map(DemoProject::projectJson).toList())
                + "]}";
    }

    private DemoProject load(String slug) throws IOException {
        String dir = ROOT + slug + "/";
        ProjectFile file = json.readValue(text(dir + "project.json"), ProjectFile.class);
        String repositories =
                json.writeValueAsString(Map.of("count", file.repositories().size(), "value", file.repositories()));
        String projectJson =
                json.writeValueAsString(
                        Map.of(
                                "id", file.id(),
                                "name", file.name(),
                                "state", "wellFormed",
                                "visibility", "private"));
        List<DemoPullRequest> prs = new ArrayList<>();
        for (long id : file.pullRequests()) {
            prs.add(loadPullRequest(dir + "pr-" + id + "/", id));
        }
        return new DemoProject(
                file.organization(), file.name(), file.id(), repositories, projectJson, prs);
    }

    private DemoPullRequest loadPullRequest(String dir, long id) throws IOException {
        ObjectNode detail = (ObjectNode) json.readTree(dated(text(dir + "pr.json")));
        String description = text(dir + "description.md");
        detail.put("description", description);
        ObjectNode row = detail.deepCopy();
        row.put(
                "description",
                description.substring(0, Math.min(LIST_DESCRIPTION_CHARS, description.length())));

        String threads = "{\"count\":" + count(text(dir + "threads.json")) + ",\"value\":" + dated(text(dir + "threads.json")) + "}";
        String iterations = "{\"count\":" + count(text(dir + "iterations.json")) + ",\"value\":" + dated(text(dir + "iterations.json")) + "}";

        ChangeSpec[] specs = json.readValue(text(dir + "changes.json"), ChangeSpec[].class);
        int iterationCount = json.readTree(text(dir + "iterations.json")).size();
        Map<String, String> changes = new LinkedHashMap<>();
        for (int iteration = 1; iteration <= iterationCount; iteration++) {
            List<Map<String, Object>> entries = new ArrayList<>();
            for (ChangeSpec spec : specs) {
                if (spec.iterations() == null || spec.iterations().contains(iteration)) {
                    entries.add(entry(dir, spec));
                }
            }
            changes.put(
                    String.valueOf(iteration),
                    json.writeValueAsString(Map.of("changeEntries", entries)));
        }
        Set<String> bases = new HashSet<>();
        json.readTree(text(dir + "iterations.json"))
                .forEach(it -> bases.add(it.path("commonRefCommit").path("commitId").asString()));
        Map<String, byte[]> before = new HashMap<>();
        Map<String, byte[]> after = new HashMap<>();
        for (ChangeSpec spec : specs) {
            if (Boolean.TRUE.equals(spec.skipped())) {
                continue;
            }
            String oldPath = spec.originalPath() != null ? spec.originalPath() : spec.path();
            if (!spec.type().equals("add")) {
                before.put(oldPath, bytes(dir + "before" + oldPath));
            }
            if (!spec.type().contains("delete")) {
                after.put(spec.path(), bytes(dir + "after" + spec.path()));
            }
        }
        return new DemoPullRequest(
                id,
                json.writeValueAsString(detail),
                json.writeValueAsString(row),
                threads,
                iterations,
                changes,
                bases,
                before,
                after);
    }

    private Map<String, Object> entry(String dir, ChangeSpec spec) throws IOException {
        Map<String, Object> entry = new LinkedHashMap<>();
        entry.put("changeTrackingId", spec.id());
        entry.put("changeId", spec.id());
        if (Boolean.TRUE.equals(spec.skipped())) {
            entry.put("changeType", "edit");
            entry.put("item", Map.of("gitObjectType", "blob"));
            return entry;
        }
        boolean delete = spec.type().contains("delete");
        boolean add = spec.type().equals("add");
        String oldPath = spec.originalPath() != null ? spec.originalPath() : spec.path();
        Map<String, Object> item = new LinkedHashMap<>();
        if (!delete) {
            item.put("objectId", store(dir + "after" + spec.path()));
        }
        if (!add) {
            item.put("originalObjectId", store(dir + "before" + oldPath));
        }
        if (!delete) {
            item.put("gitObjectType", "blob");
            item.put("path", spec.path());
        } else {
            item.put("path", null);
            entry.put("originalPath", spec.path());
        }
        entry.put("item", item);
        entry.put("changeType", spec.type());
        if (spec.originalPath() != null) {
            entry.put("originalPath", spec.originalPath());
        }
        return entry;
    }

    private static byte[] bytes(String resource) throws IOException {
        return new ClassPathResource(resource).getContentAsByteArray();
    }

    /** The file at a commit of a pull request: the merge base has the old bytes, a head the new. */
    Optional<byte[]> item(String project, String path, String commitId) {
        return project(project).stream()
                .flatMap(p -> p.pullRequests().stream())
                .filter(pr -> pr.before().containsKey(path) || pr.after().containsKey(path))
                .map(pr ->
                        pr.baseCommits().contains(commitId)
                                ? pr.before().get(path)
                                : pr.after().getOrDefault(path, pr.before().get(path)))
                .filter(b -> b != null)
                .findFirst();
    }

    /** Keeps the bytes under their git blob id (upper case, as the server answers) and returns it. */
    private String store(String resource) throws IOException {
        byte[] bytes = new ClassPathResource(resource).getContentAsByteArray();
        String id = gitBlobId(bytes);
        blobs.putIfAbsent(id.toLowerCase(Locale.ROOT), bytes);
        return id;
    }

    private static String gitBlobId(byte[] bytes) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-1");
            digest.update(("blob " + bytes.length + "\0").getBytes(StandardCharsets.US_ASCII));
            digest.update(bytes);
            return HexFormat.of().withUpperCase().formatHex(digest.digest());
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private int count(String arrayJson) {
        return json.readTree(arrayJson).size();
    }

    /** Replaces {@code "now-PT5H"} markers with that long before startup, so ages stay fresh. */
    private String dated(String text) {
        Matcher matcher = RELATIVE_DATE.matcher(text);
        StringBuilder out = new StringBuilder();
        while (matcher.find()) {
            Instant at = now.minus(Duration.parse(matcher.group(1)));
            matcher.appendReplacement(out, "\"" + at + "\"");
        }
        matcher.appendTail(out);
        return out.toString();
    }

    private static String text(String resource) throws IOException {
        return new ClassPathResource(resource).getContentAsString(StandardCharsets.UTF_8);
    }
}
