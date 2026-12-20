package com.dragonsoftworks.zendiff.connections.internal;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ConnectionRepository extends JpaRepository<SavedConnection, UUID> {

    List<SavedConnection> findAllByOrderByCreatedAtAscIdAsc();

    List<SavedConnection> findByActiveTrue();

    Optional<SavedConnection> findFirstByIdNotOrderByCreatedAtAscIdAsc(UUID id);
}
