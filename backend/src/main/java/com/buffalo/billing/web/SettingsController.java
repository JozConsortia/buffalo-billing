package com.buffalo.billing.web;

import com.buffalo.billing.model.CompanySettings;
import com.buffalo.billing.service.SettingsService;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/settings")
public class SettingsController {

    private final SettingsService service;

    public SettingsController(SettingsService service) {
        this.service = service;
    }

    @GetMapping
    public CompanySettings get() {
        return service.get();
    }

    @PutMapping
    public CompanySettings update(@RequestBody CompanySettings settings) {
        return service.update(settings);
    }
}
