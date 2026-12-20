package com.tiffingrid.dto;

import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class PaymentWebhookRequest {

    private String orderId;

    private String orderPaymentId;

    @NotNull(message = "Payment event type is required")
    private PaymentEventType eventType;

    public enum PaymentEventType {
        PAYMENT_SUCCEEDED,
        PAYMENT_FAILED
    }
}
