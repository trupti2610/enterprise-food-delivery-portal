package com.tiffingrid.controller;

import com.tiffingrid.dto.CreateSubscriptionRequest;
import com.tiffingrid.dto.SkipDateRequest;
import com.tiffingrid.dto.UpdateSubscriptionStatusRequest;
import com.tiffingrid.model.TiffinSubscription;
import com.tiffingrid.service.SubscriptionService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/subscriptions")
@RequiredArgsConstructor
public class SubscriptionController {

    private final SubscriptionService subscriptionService;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public TiffinSubscription create(
            @Valid @RequestBody CreateSubscriptionRequest request,
            Authentication auth) {
        return subscriptionService.createSubscription(auth.getName(), request);
    }

    @GetMapping("/mine")
    public List<TiffinSubscription> mine(Authentication auth) {
        return subscriptionService.getMySubscriptions(auth.getName());
    }

    @PatchMapping("/{id}/skip-date")
    public TiffinSubscription skipDate(
            @PathVariable String id,
            @Valid @RequestBody SkipDateRequest request,
            Authentication auth) {
        return subscriptionService.skipDate(auth.getName(), id, request.getDate());
    }

    @PatchMapping("/{id}/status")
    public TiffinSubscription updateStatus(
            @PathVariable String id,
            @Valid @RequestBody UpdateSubscriptionStatusRequest request,
            Authentication auth) {
        return subscriptionService.updateStatus(auth.getName(), id, request.getStatus());
    }
}
