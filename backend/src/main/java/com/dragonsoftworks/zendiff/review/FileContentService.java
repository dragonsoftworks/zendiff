package com.dragonsoftworks.zendiff.review;

import com.dragonsoftworks.zendiff.review.internal.ContentCache;
import com.dragonsoftworks.zendiff.review.internal.ContentClassifier;
import com.dragonsoftworks.zendiff.review.internal.ObjectIds;
import com.dragonsoftworks.zendiff.review.internal.ProviderAccess;
import com.dragonsoftworks.zendiff.review.internal.ProviderSession;
import com.dragonsoftworks.zendiff.shared.provider.ContentKey;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestRef;

import lombok.RequiredArgsConstructor;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;

/** Fetches file versions through a bounded in-memory cache and classifies them for display. */
@Service
@RequiredArgsConstructor
public class FileContentService {

    private final ProviderAccess access;
    private final ContentCache cache;

    public FileContentResponse content(
            PullRequestRef ref,
            String path,
            @Nullable String objectId,
            String commit,
            boolean full) {
        ProviderSession session = access.session();
        String normalized =
                objectId == null || objectId.isBlank() ? null : ObjectIds.normalize(objectId);
        var key = new ContentKey(path, normalized, commit);
        byte[] bytes =
                access.call(
                        session,
                        () ->
                                cache.get(
                                        cacheKey(session, key),
                                        () ->
                                                session.provider()
                                                        .content(
                                                                session.target(),
                                                                session.secret(),
                                                                ref,
                                                                key)));
        return ContentClassifier.classify(path, bytes, full);
    }

    private static String cacheKey(ProviderSession session, ContentKey key) {
        String what = key.objectId() != null ? key.objectId() : key.commitSha() + ":" + key.path();
        return session.active().providerKind().id() + ":" + session.connectionId() + ":" + what;
    }
}
