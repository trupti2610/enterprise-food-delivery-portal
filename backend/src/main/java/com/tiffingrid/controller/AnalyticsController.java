package com.tiffingrid.controller;

import com.tiffingrid.dto.AnalyticsResponse;
import com.tiffingrid.service.AnalyticsService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin")
@RequiredArgsConstructor
public class AnalyticsController {

    private final AnalyticsService analyticsService;

    @GetMapping("/analytics")
    @PreAuthorize("hasRole('KITCHEN_ADMIN')")
    public AnalyticsResponse getAnalytics() {
        return analyticsService.getKitchenAnalytics();
    }
}
