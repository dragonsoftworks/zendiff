package com.dragonsoftworks.zendiff.connections.internal;

import static org.hibernate.annotations.UuidGenerator.Style.VERSION_7;

import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import org.hibernate.annotations.UuidGenerator;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import java.time.Instant;
import java.util.UUID;

/** One provider connection; its token lives only in the keychain (key {@code connection.<id>}). */
@Entity
@Table(name = "connection")
@EntityListeners(AuditingEntityListener.class)
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED, force = true)
public class SavedConnection {

    @Id
    @UuidGenerator(style = VERSION_7)
    private UUID id;

    @NotNull
    @Size(max = 4096)
    @Column(name = "name", nullable = false)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(name = "provider_kind", nullable = false)
    private ProviderKind providerKind;

    @NotNull
    @Size(max = 2048)
    @Column(name = "server_url", nullable = false)
    private String serverUrl;

    @NotNull
    @Size(max = 256)
    @Column(name = "project", nullable = false)
    private String project;

    @Setter
    @Column(name = "active", nullable = false)
    private boolean active;

    @Version private Long version;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @LastModifiedDate
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public SavedConnection(
            String name,
            ProviderKind providerKind,
            String serverUrl,
            String project,
            boolean active) {
        this.active = active;
        update(name, providerKind, serverUrl, project);
    }

    public final void update(
            String name, ProviderKind providerKind, String serverUrl, String project) {
        this.name = name;
        this.providerKind = providerKind;
        this.serverUrl = serverUrl;
        this.project = project;
    }
}
