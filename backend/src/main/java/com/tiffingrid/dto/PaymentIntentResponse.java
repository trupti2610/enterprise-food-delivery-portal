package com.tiffingrid.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PaymentIntentResponse {

    private String orderId;
    private String orderPaymentId;
    private String clientSecret;
    private BigDecimal amount;
    private String currency;
    private String paymentStatus;
}
