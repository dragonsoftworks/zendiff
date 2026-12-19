package com.dragonsoftworks.zendiff.settings.web;

import com.dragonsoftworks.zendiff.settings.SettingsService;
import com.dragonsoftworks.zendiff.settings.SettingsStatusResponse;

import io.swagger.v3.oas.annotations.tags.Tag;

import lombok.RequiredArgsConstructor;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/settings")
@Tag(name = "settings")
@RequiredArgsConstructor
class SettingsController {

    private final SettingsService settings;

    @GetMapping("/status")
    SettingsStatusResponse status() {
        return settings.status();
    }
}
