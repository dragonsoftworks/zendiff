package com.dragonsoftworks.zendiff.review.internal;

import java.util.Locale;

/** Object ids are compared and stored lower-case. */
public final class ObjectIds {

    private ObjectIds() {}

    public static String normalize(String objectId) {
        return objectId.toLowerCase(Locale.ROOT);
    }
}
