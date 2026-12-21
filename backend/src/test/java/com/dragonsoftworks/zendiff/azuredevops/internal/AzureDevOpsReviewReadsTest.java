package com.dragonsoftworks.zendiff.azuredevops.internal;

import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.BASIC_AUTH;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.CLOUD_URL;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.PROJECT;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.SECRET;
import static com.dragonsoftworks.zendiff.azuredevops.internal.AzureDevOpsTestSupport.fixture;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.dragonsoftworks.zendiff.shared.provider.AnchorKind;
import com.dragonsoftworks.zendiff.shared.provider.ChangeKind;
import com.dragonsoftworks.zendiff.shared.provider.CommentThread;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.ContentKey;
import com.dragonsoftworks.zendiff.shared.provider.FileChange;
import com.dragonsoftworks.zendiff.shared.provider.ProviderFailure;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestDetail;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestRef;
import com.dragonsoftworks.zendiff.shared.provider.Revision;
import com.dragonsoftworks.zendiff.shared.provider.RevisionChanges;
import com.dragonsoftworks.zendiff.shared.provider.Side;
import com.dragonsoftworks.zendiff.shared.provider.ThreadStatus;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

/** The review reads against the recorded-shape fixtures; each test pins one quirk. */
class AzureDevOpsReviewReadsTest {

    private static final String REPO = "33333333-4444-5555-6666-777777777777";
    private static final PullRequestRef REF = new PullRequestRef(REPO, 42);
    private static final ConnectionTarget TARGET = new ConnectionTarget(CLOUD_URL, PROJECT);
    private static final String PR_URL =
            CLOUD_URL + "/Sample%20Project/_apis/git/repositories/" + REPO + "/";
    private static final String V = "api-version=" + AzureDevOpsClient.API_VERSION;

    private MockRestServiceServer server;
    private AzureDevOpsClient client;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        AzureDevOpsTransport.configure(builder, AzureDevOpsTestSupport.JSON);
        server = MockRestServiceServer.bindTo(builder).build();
        AzureDevOpsHttp http =
                new AzureDevOpsHttp(AzureDevOpsTestSupport.api(builder), Clock.systemUTC());
        JsonMapper json = JsonMapper.builder().build();
        client =
                new AzureDevOpsClient(
                        null,
                        null,
                        AzureDevOpsPullRequestReaderTest.reader(builder),
                        new AzureDevOpsWriter(http, json, new AzureDevOpsThreadMapperImpl()),
                        new AzureDevOpsRevisionReader(
                                http, json, new AzureDevOpsRevisionMapperImpl()),
                        new AzureDevOpsReviewThreadReader(
                                http, json, new AzureDevOpsThreadMapperImpl()),
                        new AzureDevOpsContentReader(http));
    }

    private void expect(String url, String body) {
        server.expect(requestTo(url))
                .andExpect(header(HttpHeaders.AUTHORIZATION, BASIC_AUTH))
                .andRespond(withSuccess(body, MediaType.APPLICATION_JSON));
    }

    private static String changesUrl(int iteration, int skip) {
        return PR_URL
                + "pullRequests/42/iterations/"
                + iteration
                + "/changes?$compareTo=0&$top=2000&$skip="
                + skip
                + "&"
                + V;
    }

    private static byte[] bytes(String name) throws IOException {
        return new ClassPathResource("azuredevops/" + name).getContentAsByteArray();
    }

    private RevisionChanges allChanges() {
        expect(changesUrl(2, 0), fixture("iteration-changes-page-1.json"));
        expect(changesUrl(2, 5), fixture("iteration-changes-page-2.json"));
        return client.changes(TARGET, SECRET, REF, "2");
    }

    private static Map<String, FileChange> byPath(RevisionChanges changes) {
        return changes.files().stream()
                .collect(Collectors.toMap(FileChange::path, Function.identity()));
    }

    private Map<String, CommentThread> threadsById() {
        expect(PR_URL + "pullRequests/42/threads?" + V, fixture("threads-review.json"));
        return client.threads(TARGET, SECRET, REF).stream()
                .collect(Collectors.toMap(CommentThread::id, Function.identity()));
    }

    @Test
    void detailKeepsTheFullDescription() {
        expect(PR_URL + "pullRequests/42?" + V, fixture("pull-request-detail.json"));

        PullRequestDetail detail = client.pullRequest(TARGET, SECRET, REF);

        assertThat(detail.description()).hasSizeGreaterThan(400).contains("```", "@<");
        assertThat(detail.summary().id()).isEqualTo(42);
        assertThat(detail.summary().title()).isEqualTo("Add inbox filtering");
        assertThat(detail.summary().reviewers()).isNotEmpty();
        assertThat(detail.summary().createdAt()).isNotNull();
    }

    @Test
    void revisionsUseMergeBaseAndSourceCommitOldestFirst() {
        expect(
                PR_URL + "pullRequests/42/iterations?includeCommits=true&" + V,
                fixture("iterations.json"));

        List<Revision> revisions = client.revisions(TARGET, SECRET, REF);

        assertThat(revisions).extracting(Revision::id).containsExactly("1", "2");
        assertThat(revisions).extracting(Revision::ordinal).containsExactly(1, 2);
        assertThat(revisions.getFirst().baseSha())
                .isEqualTo("650443eb4e028c9940493fe8afc60a3d7bd29b5d");
        assertThat(revisions.getFirst().headSha())
                .isEqualTo("bec57fd00361677ead4818f73773e6628145a0ec");
        assertThat(revisions.getLast().headSha())
                .isEqualTo("cf131a9a22da4a67e6c995e734cc99d1215c0ca0");
        assertThat(revisions)
                .allSatisfy(r -> {
                    assertThat(r.startSha()).isNull();
                    assertThat(r.createdAt()).isNotNull();
                });
    }

    @Test
    void changesFollowNextSkipAcrossPages() {
        RevisionChanges changes = allChanges();

        assertThat(changes.revisionId()).isEqualTo("2");
        assertThat(changes.files()).hasSize(8);
        server.verify();
    }

    @Test
    void objectIdsAreLowerCased() {
        Map<String, FileChange> files = byPath(allChanges());

        FileChange edit = files.get("/src/app/inbox/filter.ts");
        assertThat(edit.newObjectId()).isEqualTo("2dd8a26f73f69b5bb4ccdd0194c807085dbeb740");
        assertThat(edit.oldObjectId()).isEqualTo("2c5d6bbf33299f2f1b41ff10b143ca869e9cdab3");
        assertThat(edit.kind()).isEqualTo(ChangeKind.MODIFY);
        assertThat(files.get("/assets/inbox-empty.png").newObjectId())
                .isEqualTo("e927cf8fa242655834d2bfb320d0e84f5c0a5796");
    }

    @Test
    void addHasNoOldObjectId() {
        FileChange add = byPath(allChanges()).get("/src/app/inbox/filter.test.ts");

        assertThat(add.kind()).isEqualTo(ChangeKind.ADD);
        assertThat(add.oldObjectId()).isNull();
        assertThat(add.oldPath()).isNull();
    }

    @Test
    void combinedEditRenameIsARenameWithItsOldPath() {
        Map<String, FileChange> files = byPath(allChanges());
        FileChange renamed = files.get("/src/app/inbox/queryParser.ts");

        assertThat(renamed.kind()).isEqualTo(ChangeKind.RENAME);
        assertThat(renamed.oldPath()).isEqualTo("/src/app/inbox/search.ts");
        assertThat(files.get("/src/app/inbox/filterTypes.ts").kind()).isEqualTo(ChangeKind.RENAME);
    }

    @Test
    void deleteTakesItsPathFromOriginalPath() {
        FileChange deleted = byPath(allChanges()).get("/src/app/inbox/legacyFilter.ts");

        assertThat(deleted.kind()).isEqualTo(ChangeKind.DELETE);
        assertThat(deleted.newObjectId()).isNull();
        assertThat(deleted.oldObjectId()).isEqualTo("29377e184ccf059fc6c327c04479a2bf298db512");
    }

    @Test
    void unknownTrackingIdIsNull() {
        Map<String, FileChange> files = byPath(allChanges());

        assertThat(files.get("/src/app/inbox/README.md").trackingId()).isNull();
        assertThat(files.get("/src/app/inbox/filter.ts").trackingId()).isEqualTo("1");
    }

    @Test
    void entryWithoutPathIsCountedAsSkipped() {
        RevisionChanges changes = allChanges();

        assertThat(changes.skipped()).isEqualTo(1);
        assertThat(changes.files()).noneMatch(f -> f.path() == null);
    }

    @Test
    void emptyPageStopsPaging() {
        expect(changesUrl(2, 0), "{\"changeEntries\":[],\"nextSkip\":100}");

        assertThat(client.changes(TARGET, SECRET, REF, "2").files()).isEmpty();
    }

    @Test
    void nonAdvancingSkipStopsPaging() {
        expect(
                changesUrl(2, 0),
                fixture("iteration-changes-page-1.json")
                        .replace("\"nextSkip\": 5", "\"nextSkip\": 0"));

        assertThat(client.changes(TARGET, SECRET, REF, "2").files()).hasSize(5);
        server.verify();
    }

    @Test
    void pageCapFails() {
        String page = fixture("iteration-changes-page-1.json");
        for (int i = 0; i < AzureDevOpsRevisionReader.MAX_PAGES; i++) {
            expect(
                    changesUrl(2, i * 5),
                    page.replace("\"nextSkip\": 5", "\"nextSkip\": " + (i + 1) * 5));
        }

        assertThatThrownBy(() -> client.changes(TARGET, SECRET, REF, "2"))
                .isInstanceOfSatisfying(
                        ProviderFailure.class,
                        e -> assertThat(e.getOutcome()).isEqualTo(Outcome.UNREACHABLE));
    }

    @Test
    void folderEntriesAreIgnored() {
        expect(
                changesUrl(2, 0),
                "{\"changeEntries\":[{\"changeType\":\"edit\",\"item\":{\"path\":\"/src\","
                        + "\"isFolder\":true}}]}");

        RevisionChanges changes = client.changes(TARGET, SECRET, REF, "2");

        assertThat(changes.files()).isEmpty();
        assertThat(changes.skipped()).isZero();
    }

    @Test
    void lineThreadOnTheRightKeepsItsRange() {
        CommentThread thread = threadsById().get("201");

        assertThat(thread.anchor().kind()).isEqualTo(AnchorKind.LINE);
        assertThat(thread.anchor().path()).isEqualTo("/src/app/inbox/filter.ts");
        assertThat(thread.anchor().side()).isEqualTo(Side.RIGHT);
        assertThat(thread.anchor().startLine()).isEqualTo(8);
        assertThat(thread.anchor().endLine()).isEqualTo(8);
        assertThat(thread.revisionId()).isEqualTo("2");
        assertThat(thread.status()).isEqualTo(ThreadStatus.OPEN);
        assertThat(thread.resolvable()).isTrue();
    }

    @Test
    void multiLineThreadOnTheLeft() {
        CommentThread thread = threadsById().get("202");

        assertThat(thread.anchor().side()).isEqualTo(Side.LEFT);
        assertThat(thread.anchor().startLine()).isEqualTo(2);
        assertThat(thread.anchor().endLine()).isEqualTo(4);
        assertThat(thread.revisionId()).isEqualTo("1");
        assertThat(thread.status()).isEqualTo(ThreadStatus.OPEN);
    }

    @Test
    void fileLevelAndPullRequestLevelAnchors() {
        Map<String, CommentThread> threads = threadsById();

        assertThat(threads.get("203").anchor().kind()).isEqualTo(AnchorKind.FILE);
        assertThat(threads.get("203").anchor().path()).isEqualTo("/src/app/inbox/filter.test.ts");
        assertThat(threads.get("204").anchor().kind()).isEqualTo(AnchorKind.PULL_REQUEST);
        assertThat(threads.get("204").revisionId()).isNull();
    }

    @Test
    void allSixStatusesMap() {
        Map<String, CommentThread> threads = threadsById();

        assertThat(threads.get("201").status()).isEqualTo(ThreadStatus.OPEN);
        assertThat(threads.get("202").status()).isEqualTo(ThreadStatus.OPEN);
        assertThat(threads.get("203").status()).isEqualTo(ThreadStatus.RESOLVED);
        assertThat(threads.get("204").status()).isEqualTo(ThreadStatus.WONT_FIX);
        assertThat(threads.get("205").status()).isEqualTo(ThreadStatus.RESOLVED);
        assertThat(threads.get("206").status()).isEqualTo(ThreadStatus.RESOLVED);
    }

    @Test
    void deletedCommentsAndEmptyThreadsAreDropped() {
        Map<String, CommentThread> threads = threadsById();

        assertThat(threads.get("201").comments()).extracting(c -> c.id()).containsExactly("1", "2");
        assertThat(threads).doesNotContainKey("207");
    }

    @Test
    void repliesLinkToTheirParentAndRootsHaveNone() {
        CommentThread thread = threadsById().get("201");

        assertThat(thread.comments().getFirst().parentId()).isNull();
        assertThat(thread.comments().get(1).parentId()).isEqualTo("1");
        assertThat(thread.comments().getFirst().author().displayName()).isEqualTo("Dana Developer");
    }

    @Test
    void systemThreadWithoutStatusIsOpenAndNotResolvable() {
        CommentThread thread = threadsById().get("208");

        assertThat(thread.status()).isEqualTo(ThreadStatus.OPEN);
        assertThat(thread.resolvable()).isFalse();
        assertThat(thread.anchor().kind()).isEqualTo(AnchorKind.PULL_REQUEST);
        assertThat(thread.comments().getFirst().system()).isTrue();
    }

    @Test
    void blobIsFetchedByLowerCasedObjectIdWithOctetStreamFormat() throws IOException {
        byte[] text = bytes("blob-text.bin");
        server.expect(
                        requestTo(
                                PR_URL
                                        + "blobs/2dd8a26f73f69b5bb4ccdd0194c807085dbeb740"
                                        + "?$format=octetstream&"
                                        + V))
                .andExpect(header(HttpHeaders.AUTHORIZATION, BASIC_AUTH))
                .andRespond(withSuccess(text, MediaType.APPLICATION_OCTET_STREAM));

        byte[] content =
                client.content(
                        TARGET,
                        SECRET,
                        REF,
                        new ContentKey(
                                "/src/app/inbox/filter.ts",
                                "2DD8A26F73F69B5BB4CCDD0194C807085DBEB740",
                                "cf131a9a22da4a67e6c995e734cc99d1215c0ca0"));

        assertThat(content).isEqualTo(text);
    }

    @Test
    void binaryContentKeepsItsBytes() throws IOException {
        byte[] png = bytes("blob-binary.bin");
        server.expect(
                        requestTo(
                                PR_URL
                                        + "blobs/e927cf8fa242655834d2bfb320d0e84f5c0a5796"
                                        + "?$format=octetstream&"
                                        + V))
                .andRespond(withSuccess(png, MediaType.APPLICATION_OCTET_STREAM));

        byte[] content =
                client.content(
                        TARGET,
                        SECRET,
                        REF,
                        new ContentKey(
                                "/assets/inbox-empty.png",
                                "e927cf8fa242655834d2bfb320d0e84f5c0a5796",
                                "cf131a9a22da4a67e6c995e734cc99d1215c0ca0"));

        assertThat(content).isEqualTo(png);
    }

    @Test
    void withoutObjectIdTheFileComesByPathAtTheCommit() throws IOException {
        byte[] text = bytes("blob-text.bin");
        server.expect(
                        requestTo(
                                PR_URL
                                        + "items?path=%2Fsrc%2Fapp%2Finbox%2Ffilter.ts"
                                        + "&versionDescriptor.versionType=commit"
                                        + "&versionDescriptor.version="
                                        + "cf131a9a22da4a67e6c995e734cc99d1215c0ca0"
                                        + "&$format=octetstream&"
                                        + V))
                .andRespond(withSuccess(text, MediaType.APPLICATION_OCTET_STREAM));

        byte[] content =
                client.content(
                        TARGET,
                        SECRET,
                        REF,
                        new ContentKey(
                                "/src/app/inbox/filter.ts",
                                null,
                                "cf131a9a22da4a67e6c995e734cc99d1215c0ca0"));

        assertThat(content).isEqualTo(text);
    }

    @Test
    void contentLargerThanTheHardCapFails() {
        server.expect(requestTo(PR_URL + "blobs/abcd?$format=octetstream&" + V))
                .andRespond(
                        withSuccess(
                                new byte[AzureDevOpsContentReader.MAX_CONTENT_BYTES + 1],
                                MediaType.APPLICATION_OCTET_STREAM));

        assertFails(
                () -> client.content(TARGET, SECRET, REF, new ContentKey("/a", "abcd", "abcd")),
                Outcome.UNREACHABLE);
    }

    @Test
    void signInPageInsteadOfContentIsUnauthorized() {
        server.expect(requestTo(PR_URL + "blobs/abcd?$format=octetstream&" + V))
                .andRespond(withSuccess(fixture("login-page.html"), MediaType.TEXT_HTML));

        assertFails(
                () -> client.content(TARGET, SECRET, REF, new ContentKey("/a", "abcd", "abcd")),
                Outcome.UNAUTHORIZED);
    }

    @ParameterizedTest
    @CsvSource({"401,UNAUTHORIZED", "403,MISSING_SCOPE", "404,NOT_FOUND", "500,UNREACHABLE"})
    void failuresMapOnEveryRead(int status, Outcome outcome) {
        for (int i = 0; i < 5; i++) {
            server.expect(requestTo(org.hamcrest.Matchers.startsWith(PR_URL)))
                    .andRespond(withStatus(HttpStatus.valueOf(status)));
        }

        assertFails(() -> client.pullRequest(TARGET, SECRET, REF), outcome);
        assertFails(() -> client.revisions(TARGET, SECRET, REF), outcome);
        assertFails(() -> client.changes(TARGET, SECRET, REF, "2"), outcome);
        assertFails(() -> client.threads(TARGET, SECRET, REF), outcome);
        assertFails(
                () -> client.content(TARGET, SECRET, REF, new ContentKey("/a", "abcd", "abcd")),
                outcome);
    }

    @Test
    void throttleKeepsRetryAfter() {
        int status = 429;
        server.expect(requestTo(PR_URL + "pullRequests/42/threads?" + V))
                .andRespond(
                        withStatus(HttpStatus.valueOf(status))
                                .header(HttpHeaders.RETRY_AFTER, "75"));

        assertThatThrownBy(() -> client.threads(TARGET, SECRET, REF))
                .isInstanceOfSatisfying(
                        ProviderFailure.class,
                        e -> {
                            assertThat(e.getOutcome()).isEqualTo(Outcome.THROTTLED);
                            assertThat(e.getRetryAfter()).isEqualTo(Duration.ofSeconds(75));
                        });
    }

    @Test
    void invalidInputIsRejectedBeforeAnyCall() {
        PullRequestRef bad = new PullRequestRef("a/b", 1);

        assertFails(() -> client.pullRequest(TARGET, SECRET, bad), Outcome.UNREACHABLE);
        assertFails(() -> client.revisions(TARGET, SECRET, bad), Outcome.UNREACHABLE);
        assertFails(() -> client.changes(TARGET, SECRET, bad, "1"), Outcome.UNREACHABLE);
        assertFails(() -> client.changes(TARGET, SECRET, REF, "1/../2"), Outcome.UNREACHABLE);
        assertFails(() -> client.threads(TARGET, SECRET, bad), Outcome.UNREACHABLE);
        assertFails(
                () -> client.content(TARGET, SECRET, bad, new ContentKey("/a", "abcd", "abcd")),
                Outcome.UNREACHABLE);
        assertFails(
                () -> client.content(TARGET, SECRET, REF, new ContentKey("/a", "../x", "abcd")),
                Outcome.UNREACHABLE);
        assertFails(
                () -> client.content(TARGET, SECRET, REF, new ContentKey("/a", null, "zz")),
                Outcome.UNREACHABLE);
        assertFails(() -> client.threads(TARGET, "", REF), Outcome.UNAUTHORIZED);
    }

    @ParameterizedTest
    @CsvSource({"{bad", "{\"value\":null}", "null"})
    void malformedJsonIsUnreachable(String body) {
        expect(PR_URL + "pullRequests/42/iterations?includeCommits=true&" + V, body);

        assertFails(() -> client.revisions(TARGET, SECRET, REF), Outcome.UNREACHABLE);
    }

    @Test
    void incompleteIterationIsRejected() {
        expect(
                PR_URL + "pullRequests/42/iterations?includeCommits=true&" + V,
                "{\"value\":[{\"id\":1}]}");

        assertFails(() -> client.revisions(TARGET, SECRET, REF), Outcome.UNREACHABLE);
    }

    @Test
    void pullRequestWithoutIdIsRejected() {
        expect(PR_URL + "pullRequests/42?" + V, "{\"title\":\"x\"}");

        assertFails(() -> client.pullRequest(TARGET, SECRET, REF), Outcome.UNREACHABLE);
    }

    @Test
    void lineAnchorWithoutUsableLineFallsBackToFile() {
        expect(
                PR_URL + "pullRequests/42/threads?" + V,
                "{\"value\":[{\"id\":9,\"threadContext\":{\"filePath\":\"/a.ts\","
                        + "\"rightFileStart\":{\"line\":0,\"offset\":1}},\"comments\":"
                        + "[{\"id\":1,\"parentCommentId\":0,\"content\":\"x\"}]}]}");

        List<CommentThread> threads = client.threads(TARGET, SECRET, REF);

        assertThat(threads.getFirst().anchor().kind()).isEqualTo(AnchorKind.FILE);
        assertThat(threads.getFirst().updatedAt()).isNotNull();
    }

    private static void assertFails(Runnable call, Outcome outcome) {
        assertThatThrownBy(call::run)
                .isInstanceOfSatisfying(
                        ProviderFailure.class, e -> assertThat(e.getOutcome()).isEqualTo(outcome));
    }
}
