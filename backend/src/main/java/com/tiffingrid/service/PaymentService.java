package com.tiffingrid.service;

import com.tiffingrid.dto.PaymentIntentResponse;
import com.tiffingrid.dto.PaymentWebhookRequest;
import com.tiffingrid.model.Account;
import com.tiffingrid.model.Dish;
import com.tiffingrid.model.FoodOrder;
import com.tiffingrid.repository.AccountRepository;
import com.tiffingrid.repository.DishRepository;
import com.tiffingrid.repository.FoodOrderRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class PaymentService {

    private final FoodOrderRepository orderRepository;
    private final DishRepository dishRepository;
    private final AccountRepository accountRepository;
    private final OrderEventPublisher orderEventPublisher;

    @Value("${app.payment.webhook-secret}")
    private String webhookSecret;

    public PaymentIntentResponse createPaymentIntent(String customerEmail, String orderId) {
        Account customer = requireAccount(customerEmail);
        FoodOrder order = requireOrder(orderId);
        verifyOwnership(customer, order);

        if (order.getOrderStage() != FoodOrder.OrderStage.PENDING_PAYMENT) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Order is not awaiting payment (current stage: " + order.getOrderStage() + ")"
            );
        }

        String paymentId = StringUtils.hasText(order.getPaymentReference())
                ? order.getPaymentReference()
                : "pi_tg_" + UUID.randomUUID().toString().replace("-", "").substring(0, 16);

        order.setPaymentReference(paymentId);
        order.setPaymentStatus("PENDING");
        orderRepository.save(order);

        String secretSuffix = UUID.randomUUID().toString().replace("-", "").substring(0, 20);

        return PaymentIntentResponse.builder()
                .orderId(order.getId())
                .orderPaymentId(paymentId)
                .clientSecret(paymentId + "_secret_" + secretSuffix)
                .amount(order.getGrandTotal())
                .currency("USD")
                .paymentStatus("PENDING")
                .build();
    }

    public FoodOrder handleWebhook(String signatureHeader, PaymentWebhookRequest req) {
        verifyWebhookSecret(signatureHeader);

        FoodOrder order = resolveOrderForWebhook(req);
        return processPaymentOutcome(order, req.getEventType());
    }

    public FoodOrder simulatePaymentForCustomer(
            String customerEmail, String orderId, PaymentWebhookRequest.PaymentEventType eventType) {
        Account customer = requireAccount(customerEmail);
        FoodOrder order = requireOrder(orderId);
        verifyOwnership(customer, order);

        return processPaymentOutcome(order, eventType);
    }

    public FoodOrder processPaymentOutcome(
            FoodOrder order, PaymentWebhookRequest.PaymentEventType eventType) {
        if (order.getOrderStage() != FoodOrder.OrderStage.PENDING_PAYMENT) {
            // Idempotent return so duplicate webhooks never double-restore stock or double-emit events
            log.info("Ignoring payment event {} for order {} already in stage {}",
                    eventType, order.getId(), order.getOrderStage());
            return order;
        }

        if (eventType == PaymentWebhookRequest.PaymentEventType.PAYMENT_SUCCEEDED) {
            order.setOrderStage(FoodOrder.OrderStage.RECEIVED);
            order.setPaymentStatus("SUCCEEDED");
            FoodOrder confirmed = orderRepository.save(order);
            orderEventPublisher.publishOrderCreated(confirmed);
            log.info("Payment succeeded for order {} -> RECEIVED", confirmed.getId());
            return confirmed;
        }

        // PAYMENT_FAILED: transition stage and restore reserved dailyStock quantities
        order.setOrderStage(FoodOrder.OrderStage.PAYMENT_FAILED);
        order.setPaymentStatus("FAILED");
        restoreReservedStock(order);
        FoodOrder failed = orderRepository.save(order);
        orderEventPublisher.publishStageUpdated(failed);
        log.info("Payment failed for order {} -> PAYMENT_FAILED (reserved stock restored)", failed.getId());
        return failed;
    }

    private void restoreReservedStock(FoodOrder order) {
        if (order.getItems() == null || order.getItems().isEmpty()) {
            return;
        }

        Map<String, Integer> qtyByDish = new LinkedHashMap<>();
        for (FoodOrder.OrderedDishLine line : order.getItems()) {
            if (line.getDishId() != null && line.getQty() > 0) {
                qtyByDish.merge(line.getDishId(), line.getQty(), Integer::sum);
            }
        }

        for (Map.Entry<String, Integer> entry : qtyByDish.entrySet()) {
            dishRepository.findById(entry.getKey()).ifPresent(dish -> {
                dish.setDailyStock(dish.getDailyStock() + entry.getValue());
                dishRepository.save(dish);
            });
        }
    }

    private void verifyWebhookSecret(String providedSecret) {
        if (!StringUtils.hasText(providedSecret) || !StringUtils.hasText(webhookSecret)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid payment webhook signature");
        }
        boolean matches = MessageDigest.isEqual(
                webhookSecret.getBytes(StandardCharsets.UTF_8),
                providedSecret.trim().getBytes(StandardCharsets.UTF_8)
        );
        if (!matches) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid payment webhook signature");
        }
    }

    private FoodOrder resolveOrderForWebhook(PaymentWebhookRequest req) {
        if (StringUtils.hasText(req.getOrderId())) {
            return requireOrder(req.getOrderId());
        }
        if (StringUtils.hasText(req.getOrderPaymentId())) {
            return orderRepository.findByPaymentReference(req.getOrderPaymentId())
                    .orElseThrow(() -> new ResponseStatusException(
                            HttpStatus.NOT_FOUND,
                            "Order not found for payment ID: " + req.getOrderPaymentId()));
        }
        throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Either orderId or orderPaymentId is required");
    }

    private FoodOrder requireOrder(String orderId) {
        return orderRepository.findById(orderId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Order not found: " + orderId));
    }

    private Account requireAccount(String email) {
        return accountRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Account not found"));
    }

    private void verifyOwnership(Account customer, FoodOrder order) {
        if (!customer.getId().equals(order.getCustomerId())) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "You do not have access to this order");
        }
    }
}
