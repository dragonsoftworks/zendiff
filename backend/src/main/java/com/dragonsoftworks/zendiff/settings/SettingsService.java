package com.dragonsoftworks.zendiff.settings;

import com.dragonsoftworks.zendiff.settings.internal.Setting;
import com.dragonsoftworks.zendiff.settings.internal.SettingRepository;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/** Settings rows and the first-run status (desktop.md section 4, additions). */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class SettingsService {

    /** Keys the app cannot work without; the settings page asks for them on first run. */
    static final Set<String> REQUIRED = Set.of();

    private final SettingRepository settings;

    public SettingsStatusResponse status() {
        Map<String, Setting> stored =
                settings.findAll().stream()
                        .collect(Collectors.toMap(Setting::getKey, Function.identity()));
        List<SettingStatusResponse> items =
                Stream.concat(REQUIRED.stream(), stored.keySet().stream())
                        .distinct()
                        .sorted()
                        .map(key -> item(key, stored.get(key)))
                        .toList();
        boolean complete = items.stream().noneMatch(i -> i.required() && !i.set());
        return new SettingsStatusResponse(complete, items);
    }

    @Transactional
    public void put(String key, String value) {
        settings.findByKey(key)
                .ifPresentOrElse(
                        s -> s.update(value), () -> settings.save(new Setting(key, value)));
    }

    private static SettingStatusResponse item(String key, Setting setting) {
        boolean set = setting != null && !setting.getValue().isBlank();
        return new SettingStatusResponse(key, REQUIRED.contains(key), set, null);
    }
}
