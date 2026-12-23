package com.dragonsoftworks.zendiff.review.internal;

import static org.hibernate.annotations.UuidGenerator.Style.VERSION_7;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import org.hibernate.annotations.UuidGenerator;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import java.time.Instant;
import java.util.UUID;

/** An unsent comment text, stored per pull request under a key such as {@code pr}. */
@Entity
@Table(name = "review_draft")
@EntityListeners(AuditingEntityListener.class)
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED, force = true)
public class ReviewDraft {

    @Id
    @UuidGenerator(style = VERSION_7)
    private UUID id;

    @Column(name = "connection_id", nullable = false, updatable = false)
    private final UUID connectionId;

    @NotNull
    @Size(max = 256)
    @Column(name = "repository_id", nullable = false, updatable = false)
    private final String repositoryId;

    @Column(name = "pull_request_id", nullable = false, updatable = false)
    private final long pullRequestId;

    @NotNull
    @Size(max = 4096)
    @Column(name = "draft_key", nullable = false, updatable = false)
    private final String draftKey;

    @NotNull
    @Size(max = 65536)
    @Column(name = "body", nullable = false)
    private String body;

    @Version private Long version;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @LastModifiedDate
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public ReviewDraft(
            UUID connectionId,
            String repositoryId,
            long pullRequestId,
            String draftKey,
            String body) {
        this.connectionId = connectionId;
        this.repositoryId = repositoryId;
        this.pullRequestId = pullRequestId;
        this.draftKey = draftKey;
        update(body);
    }

    public final void update(String body) {
        this.body = body;
    }
}
