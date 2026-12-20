package com.tiffingrid.service;

import com.tiffingrid.dto.CreateSubscriptionRequest;
import com.tiffingrid.dto.DailyBatchResult;
import com.tiffingrid.model.Account;
import com.tiffingrid.model.Dish;
import com.tiffingrid.model.FoodOrder;
import com.tiffingrid.model.TiffinSubscription;
import com.tiffingrid.repository.AccountRepository;
import com.tiffingrid.repository.DishRepository;
import com.tiffingrid.repository.FoodOrderRepository;
import com.tiffingrid.repository.TiffinSubscriptionRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Slf4j
@Service
@RequiredArgsConstructor
public class SubscriptionService {

    public static final int DEFAULT_DAILY_STOCK = 25;

    private final TiffinSubscriptionRepository subscriptionRepository;
    private final AccountRepository accountRepository;
    private final DishRepository dishRepository;
    private final FoodOrderRepository orderRepository;
    private final OrderEventPublisher orderEventPublisher;

    public TiffinSubscription createSubscription(String email, CreateSubscriptionRequest req) {
        Account customer = requireAccount(email);

        List<String> validDishIds = new ArrayList<>();
        for (String dishId : req.getPreferredDishIds()) {
            Dish dish = dishRepository.findById(dishId)
                    .orElseThrow(() -> new ResponseStatusException(
                            HttpStatus.NOT_FOUND, "Preferred dish not found: " + dishId));
            validDishIds.add(dish.getId());
        }

        TiffinSubscription subscription = TiffinSubscription.builder()
                .customerId(customer.getId())
                .customerEmail(customer.getEmail())
                .planType(req.getPlanType())
                .mealSlot(req.getMealSlot())
                .preferredDishIds(validDishIds)
                .skippedDates(new ArrayList<>())
                .deliveryAddress(req.getDeliveryAddress().trim())
                .status(TiffinSubscription.SubscriptionStatus.ACTIVE)
                .startDate(req.getStartDate() != null ? req.getStartDate() : LocalDate.now())
                .build();

        return subscriptionRepository.save(subscription);
    }

    public List<TiffinSubscription> getMySubscriptions(String email) {
        Account customer = requireAccount(email);
        return subscriptionRepository.findByCustomerIdOrderByCreatedAtDesc(customer.getId());
    }

    public TiffinSubscription skipDate(String email, String subscriptionId, LocalDate date) {
        Account customer = requireAccount(email);
        TiffinSubscription sub = requireOwnedSubscription(customer, subscriptionId);

        if (sub.getStatus() == TiffinSubscription.SubscriptionStatus.CANCELLED) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Cannot skip dates on a cancelled subscription");
        }

        List<LocalDate> skipped = sub.getSkippedDates() != null
                ? new ArrayList<>(sub.getSkippedDates())
                : new ArrayList<>();
        if (!skipped.contains(date)) {
            skipped.add(date);
            sub.setSkippedDates(skipped);
            return subscriptionRepository.save(sub);
        }
        return sub;
    }

    public TiffinSubscription updateStatus(
            String email, String subscriptionId, TiffinSubscription.SubscriptionStatus newStatus) {
        Account customer = requireAccount(email);
        TiffinSubscription sub = requireOwnedSubscription(customer, subscriptionId);

        if (sub.getStatus() == TiffinSubscription.SubscriptionStatus.CANCELLED
                && newStatus != TiffinSubscription.SubscriptionStatus.CANCELLED) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Cancelled subscriptions cannot be reactivated");
        }

        sub.setStatus(newStatus);
        return subscriptionRepository.save(sub);
    }

    public int resetDailyStock() {
        List<Dish> availableDishes = dishRepository.findAvailableDishes();
        for (Dish dish : availableDishes) {
            dish.setDailyStock(DEFAULT_DAILY_STOCK);
        }
        if (!availableDishes.isEmpty()) {
            dishRepository.saveAll(availableDishes);
        }
        return availableDishes.size();
    }

    public DailyBatchResult runDailyBatch(LocalDate targetDate) {
        int resetCount = resetDailyStock();
        List<Dish> availableDishes = dishRepository.findAvailableDishes();
        Map<String, Dish> dishMap = new HashMap<>();
        for (Dish dish : availableDishes) {
            dishMap.put(dish.getId(), dish);
        }

        List<TiffinSubscription> activeSubscriptions =
                subscriptionRepository.findByStatus(TiffinSubscription.SubscriptionStatus.ACTIVE);

        int ordersGenerated = 0;
        int skippedCount = 0;

        for (TiffinSubscription sub : activeSubscriptions) {
            if (!isEligibleForDate(sub, targetDate)) {
                skippedCount++;
                continue;
            }

            List<FoodOrder.OrderedDishLine> lines = new ArrayList<>();
            BigDecimal total = BigDecimal.ZERO;
            List<Dish> touchedDishes = new ArrayList<>();

            for (String dishId : sub.getPreferredDishIds()) {
                Dish dish = dishMap.get(dishId);
                if (dish == null || !dish.isAvailable() || dish.getDailyStock() < 1) {
                    continue;
                }
                dish.setDailyStock(dish.getDailyStock() - 1);
                touchedDishes.add(dish);

                BigDecimal lockedPrice = dish.getUnitPrice().setScale(2, RoundingMode.HALF_UP);
                total = total.add(lockedPrice);

                lines.add(FoodOrder.OrderedDishLine.builder()
                        .dishId(dish.getId())
                        .dishTitle(dish.getTitle())
                        .lockedPrice(lockedPrice)
                        .qty(1)
                        .spiceNote("Subscription · " + sub.getMealSlot().name())
                        .build());
            }

            if (lines.isEmpty()) {
                skippedCount++;
                continue;
            }

            dishRepository.saveAll(touchedDishes);

            FoodOrder order = FoodOrder.builder()
                    .customerId(sub.getCustomerId())
                    .customerEmail(sub.getCustomerEmail())
                    .items(lines)
                    .grandTotal(total.setScale(2, RoundingMode.HALF_UP))
                    .orderStage(FoodOrder.OrderStage.RECEIVED)
                    .dropAddress(sub.getDeliveryAddress())
                    .build();

            FoodOrder saved = orderRepository.save(order);
            orderEventPublisher.publishOrderCreated(saved);
            ordersGenerated++;
        }

        DailyBatchResult result = DailyBatchResult.builder()
                .runDate(targetDate)
                .dishesStockReset(resetCount)
                .subscriptionsEvaluated(activeSubscriptions.size())
                .ordersGenerated(ordersGenerated)
                .skippedCount(skippedCount)
                .build();

        log.info("Daily kitchen batch completed for {}: reset={} dishes, evaluated={} subs, generated={} orders, skipped={}",
                targetDate, resetCount, activeSubscriptions.size(), ordersGenerated, skippedCount);

        return result;
    }

    public boolean isEligibleForDate(TiffinSubscription sub, LocalDate date) {
        if (sub.getStatus() != TiffinSubscription.SubscriptionStatus.ACTIVE) {
            return false;
        }
        if (sub.getStartDate() != null && date.isBefore(sub.getStartDate())) {
            return false;
        }
        if (sub.getSkippedDates() != null && sub.getSkippedDates().contains(date)) {
            return false;
        }
        if (sub.getPlanType() == TiffinSubscription.PlanType.WEEKLY_5_DAYS) {
            DayOfWeek dow = date.getDayOfWeek();
            if (dow == DayOfWeek.SATURDAY || dow == DayOfWeek.SUNDAY) {
                return false;
            }
        }
        return true;
    }

    private TiffinSubscription requireOwnedSubscription(Account customer, String subscriptionId) {
        TiffinSubscription sub = subscriptionRepository.findById(subscriptionId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Subscription not found: " + subscriptionId));
        if (!customer.getId().equals(sub.getCustomerId())) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "You do not have access to this subscription");
        }
        return sub;
    }

    private Account requireAccount(String email) {
        return accountRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Account not found"));
    }
}
