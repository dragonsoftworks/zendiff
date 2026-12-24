package com.dragonsoftworks.zendiff.connections.internal;

import com.dragonsoftworks.zendiff.core.SmallTable;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

interface ConnectionRepository extends JpaRepository<SavedConnection, UUID> {

    @SmallTable(reason = "a user adds a handful of connections by hand")
    List<SavedConnection> findAllByOrderByCreatedAtAscIdAsc();

    Optional<SavedConnection> findFirstByActiveTrue();

    Optional<SavedConnection> findFirstByIdNotOrderByCreatedAtAscIdAsc(UUID id);
}
