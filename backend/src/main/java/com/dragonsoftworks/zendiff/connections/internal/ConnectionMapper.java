package com.dragonsoftworks.zendiff.connections.internal;

import com.dragonsoftworks.zendiff.connections.ConnectionResponse;

import org.mapstruct.Mapper;
import org.mapstruct.ReportingPolicy;

/** Entity to response mapping; the token is never mapped, only whether one is stored. */
@Mapper(unmappedTargetPolicy = ReportingPolicy.ERROR)
public interface ConnectionMapper {

    ConnectionRow toRow(SavedConnection connection);

    ConnectionResponse toResponse(ConnectionRow connection, boolean secretSet);
}
