package com.dragonsoftworks.zendiff.review.web;

import com.dragonsoftworks.zendiff.review.CommentResponse;
import com.dragonsoftworks.zendiff.review.CommentThreadResponse;
import com.dragonsoftworks.zendiff.review.DecisionRequest;
import com.dragonsoftworks.zendiff.review.DraftRequest;
import com.dragonsoftworks.zendiff.review.DraftResponse;
import com.dragonsoftworks.zendiff.review.FileContentResponse;
import com.dragonsoftworks.zendiff.review.FileContentService;
import com.dragonsoftworks.zendiff.review.NewThreadRequest;
import com.dragonsoftworks.zendiff.review.PullRequestReviewResponse;
import com.dragonsoftworks.zendiff.review.ReplyRequest;
import com.dragonsoftworks.zendiff.review.ReviewActionService;
import com.dragonsoftworks.zendiff.review.ReviewNotesService;
import com.dragonsoftworks.zendiff.review.ReviewService;
import com.dragonsoftworks.zendiff.review.ThreadStatusRequest;
import com.dragonsoftworks.zendiff.review.ViewedRequest;
import com.dragonsoftworks.zendiff.shared.provider.PullRequestRef;

import io.swagger.v3.oas.annotations.tags.Tag;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import lombok.RequiredArgsConstructor;

import org.jspecify.annotations.Nullable;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/review/repositories/{repositoryId}/pull-requests/{id}")
@Tag(name = "review")
@RequiredArgsConstructor
class ReviewController {

    private final ReviewService review;
    private final ReviewActionService actions;
    private final FileContentService contents;
    private final ReviewNotesService notes;

    @GetMapping
    PullRequestReviewResponse get(
            @PathVariable @Size(max = 256) String repositoryId,
            @PathVariable @Min(1) @Max(Integer.MAX_VALUE) long id) {
        return review.review(new PullRequestRef(repositoryId, id));
    }

    @GetMapping("/content")
    FileContentResponse content(
            @PathVariable @Size(max = 256) String repositoryId,
            @PathVariable @Min(1) @Max(Integer.MAX_VALUE) long id,
            @RequestParam @Size(max = 2048) String path,
            @RequestParam(required = false) @Nullable @Size(max = 128) String objectId,
            @RequestParam @Size(max = 64) String commit,
            @RequestParam(defaultValue = "false") boolean full) {
        return contents.content(new PullRequestRef(repositoryId, id), path, objectId, commit, full);
    }

    @PostMapping("/threads")
    @ResponseStatus(HttpStatus.CREATED)
    CommentThreadResponse createThread(
            @PathVariable @Size(max = 256) String repositoryId,
            @PathVariable @Min(1) @Max(Integer.MAX_VALUE) long id,
            @Valid @RequestBody NewThreadRequest request) {
        return actions.createThread(new PullRequestRef(repositoryId, id), request);
    }

    @PostMapping("/threads/{threadId}/comments")
    @ResponseStatus(HttpStatus.CREATED)
    CommentResponse reply(
            @PathVariable @Size(max = 256) String repositoryId,
            @PathVariable @Min(1) @Max(Integer.MAX_VALUE) long id,
            @PathVariable @Size(max = 128) String threadId,
            @Valid @RequestBody ReplyRequest request) {
        return actions.reply(new PullRequestRef(repositoryId, id), threadId, request);
    }

    @PatchMapping("/threads/{threadId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void setThreadStatus(
            @PathVariable @Size(max = 256) String repositoryId,
            @PathVariable @Min(1) @Max(Integer.MAX_VALUE) long id,
            @PathVariable @Size(max = 128) String threadId,
            @Valid @RequestBody ThreadStatusRequest request) {
        actions.setThreadStatus(new PullRequestRef(repositoryId, id), threadId, request.status());
    }

    @PutMapping("/decision")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void setDecision(
            @PathVariable @Size(max = 256) String repositoryId,
            @PathVariable @Min(1) @Max(Integer.MAX_VALUE) long id,
            @Valid @RequestBody DecisionRequest request) {
        actions.setDecision(new PullRequestRef(repositoryId, id), request.decision());
    }

    @PutMapping("/viewed")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void setViewed(
            @PathVariable @Size(max = 256) String repositoryId,
            @PathVariable @Min(1) @Max(Integer.MAX_VALUE) long id,
            @Valid @RequestBody ViewedRequest request) {
        notes.setViewed(new PullRequestRef(repositoryId, id), request);
    }

    @GetMapping("/drafts")
    List<DraftResponse> drafts(
            @PathVariable @Size(max = 256) String repositoryId,
            @PathVariable @Min(1) @Max(Integer.MAX_VALUE) long id) {
        return notes.drafts(new PullRequestRef(repositoryId, id));
    }

    @PutMapping("/drafts")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void saveDraft(
            @PathVariable @Size(max = 256) String repositoryId,
            @PathVariable @Min(1) @Max(Integer.MAX_VALUE) long id,
            @RequestParam @NotBlank @Size(max = 4096) String key,
            @Valid @RequestBody DraftRequest request) {
        notes.saveDraft(new PullRequestRef(repositoryId, id), key, request.body());
    }
}
