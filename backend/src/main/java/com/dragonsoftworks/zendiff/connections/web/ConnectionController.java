package com.dragonsoftworks.zendiff.connections.web;

import com.dragonsoftworks.zendiff.connections.ConnectionCreateRequest;
import com.dragonsoftworks.zendiff.connections.ConnectionResponse;
import com.dragonsoftworks.zendiff.connections.ConnectionService;
import com.dragonsoftworks.zendiff.connections.ConnectionUpdateRequest;
import com.dragonsoftworks.zendiff.connections.ProjectListRequest;
import com.dragonsoftworks.zendiff.connections.ProjectResponse;
import com.dragonsoftworks.zendiff.connections.ProviderResponse;

import io.swagger.v3.oas.annotations.tags.Tag;

import jakarta.validation.Valid;

import lombok.RequiredArgsConstructor;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api")
@Tag(name = "connections")
@RequiredArgsConstructor
class ConnectionController {

    private final ConnectionService connections;

    @GetMapping("/connections/providers")
    List<ProviderResponse> providers() {
        return connections.providers();
    }

    @GetMapping("/connections")
    List<ConnectionResponse> list() {
        return connections.list();
    }

    @GetMapping("/connections/{id}")
    ConnectionResponse get(@PathVariable UUID id) {
        return connections.get(id);
    }

    @PostMapping("/connections")
    @ResponseStatus(HttpStatus.CREATED)
    ConnectionResponse create(@Valid @RequestBody ConnectionCreateRequest request) {
        return connections.create(request);
    }

    /** A POST so the token travels in the body, never in a URL or a log line. */
    @PostMapping("/connections/projects")
    List<ProjectResponse> projects(@Valid @RequestBody ProjectListRequest request) {
        return connections.projects(request);
    }

    @PutMapping("/connections/{id}")
    ConnectionResponse update(
            @PathVariable UUID id, @Valid @RequestBody ConnectionUpdateRequest request) {
        return connections.update(id, request);
    }

    @PutMapping("/connections/{id}/active")
    ConnectionResponse activate(@PathVariable UUID id) {
        return connections.setActive(id);
    }

    @DeleteMapping("/connections/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable UUID id) {
        connections.delete(id);
    }
}
