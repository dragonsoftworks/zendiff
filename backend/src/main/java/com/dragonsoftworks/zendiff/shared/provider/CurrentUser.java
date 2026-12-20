package com.dragonsoftworks.zendiff.shared.provider;

import java.util.List;

/**
 * The authenticated user and the ids of the teams or groups it belongs to; {@code groupIds} is
 * empty when the provider cannot list them cheaply.
 */
public record CurrentUser(Identity identity, List<String> groupIds) {

    public CurrentUser {
        groupIds = List.copyOf(groupIds);
    }
}
