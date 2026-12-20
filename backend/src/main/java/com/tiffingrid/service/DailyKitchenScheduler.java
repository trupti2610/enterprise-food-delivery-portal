package com.tiffingrid.service;

import com.tiffingrid.dto.DailyBatchResult;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDate;

@Slf4j
@Component
@RequiredArgsConstructor
public class DailyKitchenScheduler {

    private final SubscriptionService subscriptionService;

    @Scheduled(cron = "0 0 6 * * *")
    public void runMorningBatch() {
        log.info("Triggering scheduled 06:00 morning kitchen batch...");
        DailyBatchResult result = subscriptionService.runDailyBatch(LocalDate.now());
        log.info("Scheduled batch finished: {}", result);
    }
}
