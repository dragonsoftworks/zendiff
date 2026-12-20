package com.dragonsoftworks.zendiff.connections;

import com.dragonsoftworks.zendiff.shared.provider.CredentialKind;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;

import java.util.List;

/** A provider the app ships and the credentials it accepts. */
public record ProviderResponse(
        ProviderKind kind, String displayName, List<CredentialKind> credentialKinds) {}
