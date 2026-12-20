package com.dragonsoftworks.zendiff.review.web;

import com.dragonsoftworks.zendiff.review.PullRequestResponse;
import com.dragonsoftworks.zendiff.review.ReviewService;

import io.swagger.v3.oas.annotations.tags.Tag;

import lombok.RequiredArgsConstructor;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api")
@Tag(name = "review")
@RequiredArgsConstructor
class PullRequestController {

    private final ReviewService review;

    @GetMapping("/review/pull-requests")
    List<PullRequestResponse> list() {
        return review.openPullRequests();
    }
}
