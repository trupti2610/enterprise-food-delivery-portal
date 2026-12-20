package com.tiffingrid;

import com.tiffingrid.dto.PaymentWebhookRequest;
import com.tiffingrid.model.Dish;
import com.tiffingrid.model.FoodOrder;
import com.tiffingrid.repository.AccountRepository;
import com.tiffingrid.repository.DishRepository;
import com.tiffingrid.repository.FoodOrderRepository;
import com.tiffingrid.service.OrderEventPublisher;
import com.tiffingrid.service.PaymentService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PaymentServiceTest {

    private static final String SECRET = "test_secret_value";

    @Mock
    private FoodOrderRepository orderRepository;

    @Mock
    private DishRepository dishRepository;

    @Mock
    private AccountRepository accountRepository;

    @Mock
    private OrderEventPublisher orderEventPublisher;

    @InjectMocks
    private PaymentService paymentService;

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(paymentService, "webhookSecret", SECRET);
    }

    @Test
    void paymentSucceededWebhookTransitionsToReceivedAndEmitsOrderCreated() {
        FoodOrder pending = FoodOrder.builder()
                .id("ord-1")
                .customerEmail("buyer@tiffingrid.io")
                .orderStage(FoodOrder.OrderStage.PENDING_PAYMENT)
                .paymentReference("pi_tg_123")
                .paymentStatus("PENDING")
                .build();

        when(orderRepository.findById("ord-1")).thenReturn(Optional.of(pending));
        when(orderRepository.save(any(FoodOrder.class))).thenAnswer(inv -> inv.getArgument(0));

        PaymentWebhookRequest webhook = new PaymentWebhookRequest(
                "ord-1", "pi_tg_123", PaymentWebhookRequest.PaymentEventType.PAYMENT_SUCCEEDED);

        FoodOrder updated = paymentService.handleWebhook(SECRET, webhook);

        assertEquals(FoodOrder.OrderStage.RECEIVED, updated.getOrderStage());
        assertEquals("SUCCEEDED", updated.getPaymentStatus());
        verify(orderEventPublisher).publishOrderCreated(updated);
        verify(dishRepository, never()).save(any(Dish.class));
    }

    @Test
    void paymentFailedWebhookRestoresReservedStockAndEmitsStageUpdated() {
        Dish d1 = Dish.builder().id("d1").title("Dal Tadka").dailyStock(20).build();
        Dish d2 = Dish.builder().id("d2").title("Biryani").dailyStock(18).build();

        FoodOrder pending = FoodOrder.builder()
                .id("ord-2")
                .customerEmail("buyer@tiffingrid.io")
                .orderStage(FoodOrder.OrderStage.PENDING_PAYMENT)
                .paymentReference("pi_tg_456")
                .paymentStatus("PENDING")
                .items(List.of(
                        FoodOrder.OrderedDishLine.builder().dishId("d1").qty(2).lockedPrice(new BigDecimal("12.99")).build(),
                        FoodOrder.OrderedDishLine.builder().dishId("d2").qty(3).lockedPrice(new BigDecimal("15.99")).build()
                ))
                .build();

        when(orderRepository.findById("ord-2")).thenReturn(Optional.of(pending));
        when(dishRepository.findById("d1")).thenReturn(Optional.of(d1));
        when(dishRepository.findById("d2")).thenReturn(Optional.of(d2));
        when(dishRepository.save(any(Dish.class))).thenAnswer(inv -> inv.getArgument(0));
        when(orderRepository.save(any(FoodOrder.class))).thenAnswer(inv -> inv.getArgument(0));

        PaymentWebhookRequest webhook = new PaymentWebhookRequest(
                "ord-2", "pi_tg_456", PaymentWebhookRequest.PaymentEventType.PAYMENT_FAILED);

        FoodOrder updated = paymentService.handleWebhook(SECRET, webhook);

        assertEquals(FoodOrder.OrderStage.PAYMENT_FAILED, updated.getOrderStage());
        assertEquals("FAILED", updated.getPaymentStatus());
        assertEquals(22, d1.getDailyStock());
        assertEquals(21, d2.getDailyStock());
        verify(dishRepository).save(d1);
        verify(dishRepository).save(d2);
        verify(orderEventPublisher).publishStageUpdated(updated);
        verify(orderEventPublisher, never()).publishOrderCreated(any(FoodOrder.class));
    }

    @Test
    void webhookRejectsInvalidSecretWith401() {
        PaymentWebhookRequest webhook = new PaymentWebhookRequest(
                "ord-1", "pi_tg_123", PaymentWebhookRequest.PaymentEventType.PAYMENT_SUCCEEDED);

        ResponseStatusException ex = assertThrows(
                ResponseStatusException.class,
                () -> paymentService.handleWebhook("wrong-secret", webhook)
        );

        assertEquals(HttpStatus.UNAUTHORIZED, ex.getStatusCode());
        verify(orderRepository, never()).save(any(FoodOrder.class));
    }

    @Test
    void duplicateWebhookIsIdempotent() {
        FoodOrder alreadyFailed = FoodOrder.builder()
                .id("ord-3")
                .orderStage(FoodOrder.OrderStage.PAYMENT_FAILED)
                .paymentStatus("FAILED")
                .items(List.of(FoodOrder.OrderedDishLine.builder().dishId("d1").qty(2).build()))
                .build();

        when(orderRepository.findById("ord-3")).thenReturn(Optional.of(alreadyFailed));

        PaymentWebhookRequest webhook = new PaymentWebhookRequest(
                "ord-3", "pi_tg_789", PaymentWebhookRequest.PaymentEventType.PAYMENT_FAILED);

        FoodOrder result = paymentService.handleWebhook(SECRET, webhook);

        assertEquals(FoodOrder.OrderStage.PAYMENT_FAILED, result.getOrderStage());
        verify(dishRepository, never()).save(any(Dish.class));
        verify(orderRepository, never()).save(any(FoodOrder.class));
        verify(orderEventPublisher, never()).publishStageUpdated(any(FoodOrder.class));
    }
}
