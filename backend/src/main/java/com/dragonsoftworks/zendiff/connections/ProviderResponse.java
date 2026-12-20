package com.dragonsoftworks.zendiff.connections;

import com.dragonsoftworks.zendiff.shared.provider.Capabilities;
import com.dragonsoftworks.zendiff.shared.provider.ProviderGuide;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;

/**
 * A provider the app ships: what it supports (including its credential kinds) and the help the
 * connection form shows in place of provider terms.
 */
public record ProviderResponse(
        ProviderKind kind, String displayName, Capabilities capabilities, ProviderGuide guide) {}
