package com.tiffingrid.controller;

import com.tiffingrid.dto.DailyBatchResult;
import com.tiffingrid.service.SubscriptionService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/admin/kitchen")
@RequiredArgsConstructor
public class AdminKitchenBatchController {

    private final SubscriptionService subscriptionService;

    @PostMapping("/run-daily-batch")
    @PreAuthorize("hasRole('KITCHEN_ADMIN')")
    public DailyBatchResult runDailyBatch() {
        return subscriptionService.runDailyBatch(LocalDate.now());
    }
}
