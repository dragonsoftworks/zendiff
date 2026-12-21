package com.dragonsoftworks.zendiff.azuredevops.internal;

import lombok.RequiredArgsConstructor;

import org.jspecify.annotations.Nullable;
import org.springframework.core.io.ClassPathResource;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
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
import java.util.Optional;
import java.util.Set;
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

    /**
     * The git side of one pull request: the merge-base commits and the file bytes per path (before
     * = merge base side, after = head side).
     */
    record DemoFiles(
            Set<String> baseCommits, Map<String, byte[]> before, Map<String, byte[]> after) {}

    /**
     * The responses of one pull request: detail, list row, threads, iterations and changes. The
     * threads and the reviewers are written in memory by the demo and live as long as the process.
     * File bytes are kept per path (before = merge base side, after = head side) for item lookups.
     */
    @RequiredArgsConstructor
    static final class DemoPullRequest {

        private static final String ID = "id";
        private static final String COMMENTS = "comments";
        private static final String ME = "11111111-2222-3333-4444-555555555555";

        private final JsonMapper json = JsonMapper.builder().build();
        private final long id;
        private final ObjectNode detail;
        private final ObjectNode row;
        private final ArrayNode threads;
        private final String iterationsJson;
        private final Map<String, String> changesByIteration;
        private final DemoFiles files;

        long id() {
            return id;
        }

        Set<String> baseCommits() {
            return files.baseCommits();
        }

        Map<String, byte[]> before() {
            return files.before();
        }

        Map<String, byte[]> after() {
            return files.after();
        }

        synchronized String detailJson() {
            return json.writeValueAsString(detail);
        }

        synchronized String listJson() {
            return json.writeValueAsString(row);
        }

        synchronized String threadsJson() {
            ObjectNode root = json.createObjectNode();
            root.put("count", threads.size());
            root.set("value", threads);
            return json.writeValueAsString(root);
        }

        String iterationsJson() {
            return iterationsJson;
        }

        Map<String, String> changesByIteration() {
            return changesByIteration;
        }

        /** Adds the posted thread with ids, author and dates filled in; returns it. */
        synchronized String createThread(String body) {
            ObjectNode thread = json.readValue(body, ObjectNode.class);
            String stamp = Instant.now().toString();
            thread.put(ID, nextId(threads));
            thread.put("publishedDate", stamp);
            thread.put("lastUpdatedDate", stamp);
            thread.put("isDeleted", false);
            ArrayNode comments = thread.withArray(COMMENTS);
            int next = 1;
            for (JsonNode node : comments) {
                stampComment(asObject(node), next, stamp);
                next++;
            }
            threads.add(thread);
            return json.writeValueAsString(thread);
        }

        /** Adds a reply to a thread; returns it, or null when the thread does not exist. */
        synchronized String createComment(long threadId, String body) {
            ObjectNode thread = thread(threadId);
            if (thread == null) {
                return null;
            }
            String stamp = Instant.now().toString();
            ObjectNode comment = json.readValue(body, ObjectNode.class);
            ArrayNode comments = thread.withArray(COMMENTS);
            stampComment(comment, nextId(comments), stamp);
            comments.add(comment);
            thread.put("lastUpdatedDate", stamp);
            return json.writeValueAsString(comment);
        }

        /** Sets the status of a thread; returns it, or null when the thread does not exist. */
        synchronized String updateThread(long threadId, String body) {
            ObjectNode thread = thread(threadId);
            if (thread == null) {
                return null;
            }
            JsonNode status = json.readTree(body).get("status");
            if (status != null) {
                thread.put("status", status.asString());
            }
            thread.put("lastUpdatedDate", Instant.now().toString());
            return json.writeValueAsString(thread);
        }

        /** Records the vote of a reviewer, adding the reviewer when absent; returns it. */
        synchronized String vote(String reviewerId, String body) {
            int vote = json.readTree(body).path("vote").asInt(0);
            ObjectNode reviewer = setVote(detail, reviewerId, vote);
            setVote(row, reviewerId, vote);
            return json.writeValueAsString(reviewer);
        }

        private ObjectNode setVote(ObjectNode target, String reviewerId, int vote) {
            ArrayNode reviewers = target.withArray("reviewers");
            for (JsonNode node : reviewers) {
                if (node instanceof ObjectNode reviewer
                        && reviewerId.equals(reviewer.path(ID).asString())) {
                    reviewer.put("vote", vote);
                    return reviewer;
                }
            }
            ObjectNode added = reviewers.addObject();
            added.put(ID, reviewerId);
            added.put("displayName", "Alex Reviewer");
            added.put("vote", vote);
            added.put("isRequired", false);
            return added;
        }

        private @Nullable ObjectNode thread(long threadId) {
            for (JsonNode node : threads) {
                if (node instanceof ObjectNode thread && thread.path(ID).asLong() == threadId) {
                    return thread;
                }
            }
            return null;
        }

        private static ObjectNode asObject(JsonNode node) {
            if (node instanceof ObjectNode object) {
                return object;
            }
            throw new IllegalArgumentException("Expected JSON object, got " + node.getNodeType());
        }

        private static long nextId(ArrayNode nodes) {
            long max = 0;
            for (JsonNode node : nodes) {
                max = Math.max(max, node.path(ID).asLong());
            }
            return max + 1;
        }

        private void stampComment(ObjectNode comment, long commentId, String stamp) {
            comment.put(ID, commentId);
            comment.put("isDeleted", false);
            comment.put("publishedDate", stamp);
            comment.put("lastUpdatedDate", stamp);
            ObjectNode author = comment.putObject("author");
            author.put(ID, ME);
            author.put("displayName", "Alex Reviewer");
        }
    }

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
                + String.join(
                        ",", projects.values().stream().map(DemoProject::projectJson).toList())
                + "]}";
    }

    private DemoProject load(String slug) throws IOException {
        String dir = ROOT + slug + "/";
        ProjectFile file = json.readValue(text(dir + "project.json"), ProjectFile.class);
        String repositories =
                json.writeValueAsString(
                        Map.of("count", file.repositories().size(), "value", file.repositories()));
        String projectJson =
                json.writeValueAsString(
                        Map.of(
                                "id",
                                file.id(),
                                "name",
                                file.name(),
                                "state",
                                "wellFormed",
                                "visibility",
                                "private"));
        List<DemoPullRequest> prs = new ArrayList<>();
        for (long id : file.pullRequests()) {
            prs.add(loadPullRequest(dir + "pr-" + id + "/", id));
        }
        return new DemoProject(
                file.organization(), file.name(), file.id(), repositories, projectJson, prs);
    }

    private DemoPullRequest loadPullRequest(String dir, long id) throws IOException {
        ObjectNode detail = json.readValue(dated(text(dir + "pr.json")), ObjectNode.class);
        String description = text(dir + "description.md");
        detail.put("description", description);
        ObjectNode row = detail.deepCopy();
        row.put(
                "description",
                description.substring(0, Math.min(LIST_DESCRIPTION_CHARS, description.length())));

        ArrayNode threads = json.readValue(dated(text(dir + "threads.json")), ArrayNode.class);
        String iterationsText = text(dir + "iterations.json");
        JsonNode iterationNodes = json.readTree(iterationsText);
        String iterations =
                "{\"count\":" + iterationNodes.size() + ",\"value\":" + dated(iterationsText) + "}";

        ChangeSpec[] specs = json.readValue(text(dir + "changes.json"), ChangeSpec[].class);
        Map<String, String> changes = loadChanges(dir, specs, iterationNodes.size());
        DemoFiles files = loadFiles(dir, specs, iterationNodes);
        return new DemoPullRequest(id, detail, row, threads, iterations, changes, files);
    }

    private Map<String, String> loadChanges(String dir, ChangeSpec[] specs, int iterationCount)
            throws IOException {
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
        return changes;
    }

    private static DemoFiles loadFiles(String dir, ChangeSpec[] specs, JsonNode iterationNodes)
            throws IOException {
        Set<String> bases = new HashSet<>();
        iterationNodes.forEach(
                it -> bases.add(it.path("commonRefCommit").path("commitId").asString()));
        Map<String, byte[]> before = new HashMap<>();
        Map<String, byte[]> after = new HashMap<>();
        for (ChangeSpec spec : specs) {
            if (Boolean.TRUE.equals(spec.skipped())) {
                continue;
            }
            String oldPath = spec.originalPath() != null ? spec.originalPath() : spec.path();
            if (!"add".equals(spec.type())) {
                before.put(oldPath, bytes(dir + "before" + oldPath));
            }
            if (!spec.type().contains("delete")) {
                after.put(spec.path(), bytes(dir + "after" + spec.path()));
            }
        }
        return new DemoFiles(bases, before, after);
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
        boolean add = "add".equals(spec.type());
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

    /**
     * Keeps the bytes under their git blob id (upper case, as the server answers) and returns it.
     */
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
