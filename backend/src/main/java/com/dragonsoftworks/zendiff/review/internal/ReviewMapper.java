package com.dragonsoftworks.zendiff.review.internal;

import com.dragonsoftworks.zendiff.review.CommentResponse;
import com.dragonsoftworks.zendiff.review.CommentThreadResponse;
import com.dragonsoftworks.zendiff.review.DraftResponse;
import com.dragonsoftworks.zendiff.review.FileChangeResponse;
import com.dragonsoftworks.zendiff.review.RevisionResponse;
import com.dragonsoftworks.zendiff.shared.provider.Comment;
import com.dragonsoftworks.zendiff.shared.provider.CommentThread;
import com.dragonsoftworks.zendiff.shared.provider.FileChange;
import com.dragonsoftworks.zendiff.shared.provider.Revision;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.ReportingPolicy;

/** Provider review values to API responses. */
@Mapper(unmappedTargetPolicy = ReportingPolicy.ERROR)
public interface ReviewMapper {

    RevisionResponse toResponse(Revision revision);

    FileChangeResponse toResponse(FileChange change);

    CommentResponse toResponse(Comment comment);

    CommentThreadResponse toResponse(CommentThread thread);

    @Mapping(target = "key", source = "draftKey")
    DraftResponse toResponse(ReviewDraft draft);
}
