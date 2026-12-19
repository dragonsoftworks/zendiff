package com.dragonsoftworks.zendiff.settings.internal;

import static org.hibernate.annotations.UuidGenerator.Style.VERSION_7;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import org.hibernate.annotations.UuidGenerator;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import java.time.Instant;
import java.util.UUID;

/** One plain setting; secrets never land here (desktop.md section 5). */
@Entity
@Table(name = "setting")
@EntityListeners(AuditingEntityListener.class)
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED, force = true)
public class Setting {

    @Id
    @UuidGenerator(style = VERSION_7)
    private UUID id;

    @Column(name = "setting_key", nullable = false, unique = true)
    private final String key;

    @Column(name = "setting_value", nullable = false)
    private String value;

    @Version private Long version;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @LastModifiedDate
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public Setting(String key, String value) {
        this.key = key;
        apply(value);
    }

    public void update(String newValue) {
        apply(newValue);
    }

    private void apply(String newValue) {
        this.value = newValue;
    }
}
