package com.dragonsoftworks.zendiff.azuredevops.internal;

import com.dragonsoftworks.zendiff.shared.provider.CurrentUser;
import com.dragonsoftworks.zendiff.shared.provider.Identity;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import org.jspecify.annotations.Nullable;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.Named;
import org.mapstruct.ReportingPolicy;

import java.util.List;

/** The {@code connectionData} authenticated user and its mapping onto the neutral model. */
@Mapper(unmappedTargetPolicy = ReportingPolicy.ERROR)
interface AzureDevOpsUserMapper {

    @Mapping(target = "displayName", source = "user", qualifiedByName = "displayName")
    @Mapping(target = "isGroup", constant = "false")
    Identity toIdentity(AuthenticatedUser user);

    /** Group ids stay empty: listing memberships needs the Graph API. */
    default CurrentUser toCurrentUser(AuthenticatedUser user) {
        return new CurrentUser(toIdentity(user), List.of());
    }

    @Named("displayName")
    static String displayName(AuthenticatedUser user) {
        String custom = user.customDisplayName();
        if (custom != null && !custom.isBlank()) {
            return custom;
        }
        @Nullable String provider = user.providerDisplayName();
        return provider == null ? "" : provider;
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record AuthenticatedUser(String id, String providerDisplayName, String customDisplayName) {}
}
