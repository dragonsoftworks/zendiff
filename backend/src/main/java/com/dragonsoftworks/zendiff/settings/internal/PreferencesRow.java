package com.dragonsoftworks.zendiff.settings.internal;

import static org.hibernate.annotations.UuidGenerator.Style.VERSION_7;

import com.dragonsoftworks.zendiff.settings.ThemeChoice;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import lombok.Getter;

import org.hibernate.annotations.UuidGenerator;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import java.time.Instant;
import java.util.UUID;

/** The one row of user preferences. */
@Entity
@Table(name = "preferences")
@EntityListeners(AuditingEntityListener.class)
@Getter
public class PreferencesRow {

    @Id
    @UuidGenerator(style = VERSION_7)
    private UUID id;

    @Enumerated(EnumType.STRING)
    @Column(name = "theme", nullable = false)
    private ThemeChoice theme = ThemeChoice.DARK;

    @Version private Long version;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @LastModifiedDate
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public void update(ThemeChoice theme) {
        this.theme = theme;
    }
}
