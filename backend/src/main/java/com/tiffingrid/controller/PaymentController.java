package com.tiffingrid.controller;

import com.tiffingrid.dto.CreatePaymentIntentRequest;
import com.tiffingrid.dto.PaymentIntentResponse;
import com.tiffingrid.dto.PaymentWebhookRequest;
import com.tiffingrid.dto.SimulatePaymentRequest;
import com.tiffingrid.model.FoodOrder;
import com.tiffingrid.service.PaymentService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/payments")
@RequiredArgsConstructor
public class PaymentController {

    private final PaymentService paymentService;

    @PostMapping("/create-intent")
    public PaymentIntentResponse createIntent(
            @Valid @RequestBody CreatePaymentIntentRequest request,
            Authentication auth) {
        return paymentService.createPaymentIntent(auth.getName(), request.getOrderId());
    }

    @PostMapping("/webhook")
    public FoodOrder webhook(
            @RequestHeader(value = "X-Webhook-Secret", required = false) String webhookSecret,
            @Valid @RequestBody PaymentWebhookRequest request) {
        return paymentService.handleWebhook(webhookSecret, request);
    }

    @PostMapping("/simulate")
    public FoodOrder simulatePayment(
            @Valid @RequestBody SimulatePaymentRequest request,
            Authentication auth) {
        return paymentService.simulatePaymentForCustomer(
                auth.getName(), request.getOrderId(), request.getEventType());
    }
}
