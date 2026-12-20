package com.dragonsoftworks.zendiff.settings.internal;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface PreferencesRowRepository extends JpaRepository<PreferencesRow, UUID> {

    Optional<PreferencesRow> findFirstBy();
}
