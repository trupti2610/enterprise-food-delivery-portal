package com.tiffingrid.service;

import com.tiffingrid.dto.PlaceOrderRequest;
import com.tiffingrid.exception.InsufficientStockException;
import com.tiffingrid.model.Account;
import com.tiffingrid.model.Dish;
import com.tiffingrid.model.FoodOrder;
import com.tiffingrid.repository.AccountRepository;
import com.tiffingrid.repository.DishRepository;
import com.tiffingrid.repository.FoodOrderRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class FoodOrderService {

    private final FoodOrderRepository orderRepository;
    private final DishRepository dishRepository;
    private final AccountRepository accountRepository;
    private final OrderEventPublisher orderEventPublisher;

    public FoodOrder placeOrder(String email, PlaceOrderRequest req) {
        Account customer = requireAccount(email);

        List<FoodOrder.OrderedDishLine> lines = new ArrayList<>();
        Map<String, Dish> modifiedDishes = new LinkedHashMap<>();
        BigDecimal total = BigDecimal.ZERO;

        for (PlaceOrderRequest.OrderLineRequest entry : req.getItems()) {
            Dish liveDish = modifiedDishes.computeIfAbsent(
                    entry.getDishId(),
                    id -> dishRepository.findById(id)
                            .orElseThrow(() -> new ResponseStatusException(
                                    HttpStatus.NOT_FOUND, "Dish not found: " + id))
            );

            if (!liveDish.isAvailable()) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST, "Dish is currently unavailable: " + liveDish.getTitle());
            }

            if (liveDish.getDailyStock() < entry.getQty()) {
                throw new InsufficientStockException(
                        "Insufficient daily stock for " + liveDish.getTitle()
                                + " (available: " + liveDish.getDailyStock()
                                + ", requested: " + entry.getQty() + ")");
            }

            liveDish.setDailyStock(liveDish.getDailyStock() - entry.getQty());

            BigDecimal livePrice = liveDish.getUnitPrice().setScale(2, RoundingMode.HALF_UP);
            BigDecimal lineCost = livePrice.multiply(BigDecimal.valueOf(entry.getQty()));
            total = total.add(lineCost);

            String note = entry.getSpiceNote() == null ? null : entry.getSpiceNote().trim();

            lines.add(FoodOrder.OrderedDishLine.builder()
                    .dishId(liveDish.getId())
                    .dishTitle(liveDish.getTitle())
                    .lockedPrice(livePrice)
                    .qty(entry.getQty())
                    .spiceNote(note)
                    .build());
        }

        // Persist decremented stock with @Version optimistic lock check
        for (Dish dish : modifiedDishes.values()) {
            dishRepository.save(dish);
        }

        String paymentRef = "pi_tg_" + UUID.randomUUID().toString().replace("-", "").substring(0, 16);

        FoodOrder order = FoodOrder.builder()
                .customerId(customer.getId())
                .customerEmail(customer.getEmail())
                .items(lines)
                .grandTotal(total.setScale(2, RoundingMode.HALF_UP))
                .orderStage(FoodOrder.OrderStage.PENDING_PAYMENT)
                .paymentReference(paymentRef)
                .paymentStatus("PENDING")
                .dropAddress(req.getDropAddress().trim())
                .build();

        return orderRepository.save(order);
    }

    public List<FoodOrder> listOrdersForCustomer(String email) {
        Account customer = requireAccount(email);
        return orderRepository.findByCustomerIdOrderByPlacedAtDesc(customer.getId());
    }

    public List<FoodOrder> listAllOrders() {
        return orderRepository.findAll(Sort.by(Sort.Direction.DESC, "placedAt"));
    }

    public FoodOrder changeStage(String orderId, FoodOrder.OrderStage stage) {
        FoodOrder order = orderRepository.findById(orderId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found: " + orderId));
        order.setOrderStage(stage);
        FoodOrder updated = orderRepository.save(order);
        orderEventPublisher.publishStageUpdated(updated);
        return updated;
    }

    private Account requireAccount(String email) {
        return accountRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Account not found"));
    }
}
