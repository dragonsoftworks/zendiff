package com.dragonsoftworks.zendiff.core.web;

import com.dragonsoftworks.zendiff.core.ClientErrorRequest;
import com.dragonsoftworks.zendiff.core.ClientErrorService;

import io.swagger.v3.oas.annotations.tags.Tag;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

import lombok.RequiredArgsConstructor;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Receives the frontend's error reports (spring.md section 9, Client error reports). */
@RestController
@RequestMapping("/api/client-errors")
@Tag(name = "client-errors")
@RequiredArgsConstructor
class ClientErrorController {

    private final ClientErrorService errors;

    @PostMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void report(@Valid @RequestBody ClientErrorRequest request, HttpServletRequest http) {
        errors.report(http.getRemoteAddr(), request);
    }
}
