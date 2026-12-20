package com.tiffingrid;

import com.tiffingrid.dto.DailyBatchResult;
import com.tiffingrid.model.Account;
import com.tiffingrid.model.Dish;
import com.tiffingrid.model.FoodOrder;
import com.tiffingrid.model.TiffinSubscription;
import com.tiffingrid.repository.AccountRepository;
import com.tiffingrid.repository.DishRepository;
import com.tiffingrid.repository.FoodOrderRepository;
import com.tiffingrid.repository.TiffinSubscriptionRepository;
import com.tiffingrid.service.OrderEventPublisher;
import com.tiffingrid.service.SubscriptionService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SubscriptionServiceTest {

    @Mock
    private TiffinSubscriptionRepository subscriptionRepository;

    @Mock
    private AccountRepository accountRepository;

    @Mock
    private DishRepository dishRepository;

    @Mock
    private FoodOrderRepository orderRepository;

    @Mock
    private OrderEventPublisher orderEventPublisher;

    @InjectMocks
    private SubscriptionService subscriptionService;

    @Test
    void resetDailyStockResetsAllAvailableDishesTo25() {
        Dish d1 = Dish.builder().id("d1").title("Dal Tadka").isAvailable(true).dailyStock(3).build();
        Dish d2 = Dish.builder().id("d2").title("Masala Dosa").isAvailable(true).dailyStock(0).build();

        when(dishRepository.findAvailableDishes()).thenReturn(List.of(d1, d2));

        int resetCount = subscriptionService.resetDailyStock();

        assertEquals(2, resetCount);
        assertEquals(25, d1.getDailyStock());
        assertEquals(25, d2.getDailyStock());
        verify(dishRepository).saveAll(List.of(d1, d2));
    }

    @Test
    void runDailyBatchExcludesSkippedDatesAndGeneratesOrderForEligibleSubscription() {
        LocalDate monday = LocalDate.of(2026, 12, 21);

        Dish dish = Dish.builder()
                .id("d1")
                .title("Dal Tadka Thali")
                .unitPrice(new BigDecimal("12.99"))
                .isAvailable(true)
                .dailyStock(4)
                .build();

        TiffinSubscription skippedSub = TiffinSubscription.builder()
                .id("sub-skip")
                .customerId("c1")
                .customerEmail("skip@tiffingrid.io")
                .planType(TiffinSubscription.PlanType.WEEKLY_5_DAYS)
                .mealSlot(TiffinSubscription.MealSlot.LUNCH)
                .preferredDishIds(List.of("d1"))
                .skippedDates(new ArrayList<>(List.of(monday)))
                .deliveryAddress("10 Skip Ave")
                .status(TiffinSubscription.SubscriptionStatus.ACTIVE)
                .startDate(monday.minusDays(7))
                .build();

        TiffinSubscription activeSub = TiffinSubscription.builder()
                .id("sub-active")
                .customerId("c2")
                .customerEmail("active@tiffingrid.io")
                .planType(TiffinSubscription.PlanType.WEEKLY_5_DAYS)
                .mealSlot(TiffinSubscription.MealSlot.DINNER)
                .preferredDishIds(List.of("d1"))
                .skippedDates(new ArrayList<>())
                .deliveryAddress("22 Active Blvd")
                .status(TiffinSubscription.SubscriptionStatus.ACTIVE)
                .startDate(monday.minusDays(2))
                .build();

        when(dishRepository.findAvailableDishes()).thenReturn(List.of(dish));
        when(subscriptionRepository.findByStatus(TiffinSubscription.SubscriptionStatus.ACTIVE))
                .thenReturn(List.of(skippedSub, activeSub));
        when(orderRepository.save(any(FoodOrder.class))).thenAnswer(inv -> inv.getArgument(0));

        DailyBatchResult result = subscriptionService.runDailyBatch(monday);

        assertEquals(monday, result.getRunDate());
        assertEquals(1, result.getDishesStockReset());
        assertEquals(2, result.getSubscriptionsEvaluated());
        assertEquals(1, result.getOrdersGenerated());
        assertEquals(1, result.getSkippedCount());
        // Stock was reset to 25 and then decremented by 1 for the generated order
        assertEquals(24, dish.getDailyStock());

        ArgumentCaptor<FoodOrder> orderCaptor = ArgumentCaptor.forClass(FoodOrder.class);
        verify(orderRepository, times(1)).save(orderCaptor.capture());
        FoodOrder created = orderCaptor.getValue();
        assertEquals("active@tiffingrid.io", created.getCustomerEmail());
        assertEquals(FoodOrder.OrderStage.RECEIVED, created.getOrderStage());
        assertEquals(new BigDecimal("12.99"), created.getGrandTotal());
        verify(orderEventPublisher).publishOrderCreated(created);
    }

    @Test
    void runDailyBatchSkipsWeekendsForFiveDayPlanButDispatchesSevenDayPlan() {
        LocalDate saturday = LocalDate.of(2026, 12, 26);

        Dish dish = Dish.builder()
                .id("d1")
                .title("Chicken Biryani")
                .unitPrice(new BigDecimal("15.00"))
                .isAvailable(true)
                .dailyStock(10)
                .build();

        TiffinSubscription fiveDay = TiffinSubscription.builder()
                .id("sub-5")
                .customerId("c1")
                .customerEmail("weekday@tiffingrid.io")
                .planType(TiffinSubscription.PlanType.WEEKLY_5_DAYS)
                .mealSlot(TiffinSubscription.MealSlot.LUNCH)
                .preferredDishIds(List.of("d1"))
                .skippedDates(new ArrayList<>())
                .deliveryAddress("1 Office Park")
                .status(TiffinSubscription.SubscriptionStatus.ACTIVE)
                .startDate(saturday.minusDays(10))
                .build();

        TiffinSubscription sevenDay = TiffinSubscription.builder()
                .id("sub-7")
                .customerId("c2")
                .customerEmail("everyday@tiffingrid.io")
                .planType(TiffinSubscription.PlanType.WEEKLY_7_DAYS)
                .mealSlot(TiffinSubscription.MealSlot.DINNER)
                .preferredDishIds(List.of("d1"))
                .skippedDates(new ArrayList<>())
                .deliveryAddress("9 Home Lane")
                .status(TiffinSubscription.SubscriptionStatus.ACTIVE)
                .startDate(saturday.minusDays(10))
                .build();

        when(dishRepository.findAvailableDishes()).thenReturn(List.of(dish));
        when(subscriptionRepository.findByStatus(TiffinSubscription.SubscriptionStatus.ACTIVE))
                .thenReturn(List.of(fiveDay, sevenDay));
        when(orderRepository.save(any(FoodOrder.class))).thenAnswer(inv -> inv.getArgument(0));

        DailyBatchResult result = subscriptionService.runDailyBatch(saturday);

        assertEquals(1, result.getOrdersGenerated());
        assertEquals(1, result.getSkippedCount());
        verify(orderRepository, times(1)).save(any(FoodOrder.class));
    }

    @Test
    void skipDateAddsDateIdempotentlyAndEnforcesOwnership() {
        Account owner = Account.builder().id("c1").email("owner@tiffingrid.io").build();
        Account other = Account.builder().id("c2").email("other@tiffingrid.io").build();
        LocalDate tomorrow = LocalDate.of(2026, 12, 21);

        TiffinSubscription sub = TiffinSubscription.builder()
                .id("sub-1")
                .customerId("c1")
                .customerEmail("owner@tiffingrid.io")
                .status(TiffinSubscription.SubscriptionStatus.ACTIVE)
                .skippedDates(new ArrayList<>())
                .build();

        when(accountRepository.findByEmail("owner@tiffingrid.io")).thenReturn(Optional.of(owner));
        when(accountRepository.findByEmail("other@tiffingrid.io")).thenReturn(Optional.of(other));
        when(subscriptionRepository.findById("sub-1")).thenReturn(Optional.of(sub));
        when(subscriptionRepository.save(any(TiffinSubscription.class))).thenAnswer(inv -> inv.getArgument(0));

        TiffinSubscription updated = subscriptionService.skipDate("owner@tiffingrid.io", "sub-1", tomorrow);
        assertTrue(updated.getSkippedDates().contains(tomorrow));
        assertEquals(1, updated.getSkippedDates().size());

        // Calling skipDate again for the same date should be idempotent
        TiffinSubscription idempotent = subscriptionService.skipDate("owner@tiffingrid.io", "sub-1", tomorrow);
        assertEquals(1, idempotent.getSkippedDates().size());

        // Another customer cannot skip dates on someone else's subscription
        ResponseStatusException forbidden = assertThrows(
                ResponseStatusException.class,
                () -> subscriptionService.skipDate("other@tiffingrid.io", "sub-1", tomorrow.plusDays(1))
        );
        assertEquals(HttpStatus.FORBIDDEN, forbidden.getStatusCode());
    }
}
