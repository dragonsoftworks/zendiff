package com.dragonsoftworks.zendiff.settings.internal;

import com.dragonsoftworks.zendiff.settings.PreferencesResponse;

import org.mapstruct.Mapper;
import org.mapstruct.ReportingPolicy;

/** Preferences row to API response. */
@Mapper(unmappedTargetPolicy = ReportingPolicy.ERROR)
public interface PreferencesMapper {

    PreferencesResponse toResponse(PreferencesRow row);
}
