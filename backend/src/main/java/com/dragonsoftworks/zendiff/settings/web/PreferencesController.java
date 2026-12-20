package com.dragonsoftworks.zendiff.settings.web;

import com.dragonsoftworks.zendiff.settings.PreferencesRequest;
import com.dragonsoftworks.zendiff.settings.PreferencesResponse;
import com.dragonsoftworks.zendiff.settings.PreferencesService;

import io.swagger.v3.oas.annotations.tags.Tag;

import jakarta.validation.Valid;

import lombok.RequiredArgsConstructor;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/settings/preferences")
@Tag(name = "settings")
@RequiredArgsConstructor
class PreferencesController {

    private final PreferencesService preferences;

    @GetMapping
    PreferencesResponse get() {
        return preferences.get();
    }

    @PutMapping
    PreferencesResponse put(@Valid @RequestBody PreferencesRequest request) {
        return preferences.save(request);
    }
}
