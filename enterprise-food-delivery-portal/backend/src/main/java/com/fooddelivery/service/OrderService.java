package com.fooddelivery.service;

import com.fooddelivery.dto.request.OrderItemRequest;
import com.fooddelivery.dto.request.PlaceOrderRequest;
import com.fooddelivery.dto.response.OrderResponse;
import com.fooddelivery.exception.BadRequestException;
import com.fooddelivery.exception.ResourceNotFoundException;
import com.fooddelivery.model.MenuItem;
import com.fooddelivery.model.Order;
import com.fooddelivery.model.OrderItemSnapshot;
import com.fooddelivery.model.OrderStatus;
import com.fooddelivery.model.User;
import com.fooddelivery.repository.MenuItemRepository;
import com.fooddelivery.repository.OrderRepository;
import com.fooddelivery.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;

@Service
@RequiredArgsConstructor
public class OrderService {

    private final OrderRepository orderRepository;
    private final MenuItemRepository menuItemRepository;
    private final UserRepository userRepository;

    /**
     * Places an order using server-side menu item prices exclusively.
     * Client-submitted prices are never accepted or trusted.
     */
    public OrderResponse placeOrder(String customerEmail, PlaceOrderRequest request) {
        User customer = userRepository.findByEmail(customerEmail.toLowerCase().trim())
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found: " + customerEmail));

        if (request.getItems() == null || request.getItems().isEmpty()) {
            throw new BadRequestException("Order must contain at least one item");
        }

        List<OrderItemSnapshot> snapshots = new ArrayList<>();
        BigDecimal totalAmount = BigDecimal.ZERO;

        for (OrderItemRequest itemReq : request.getItems()) {
            MenuItem menuItem = menuItemRepository.findById(itemReq.getMenuItemId())
                    .orElseThrow(() -> new ResourceNotFoundException("Menu item not found: " + itemReq.getMenuItemId()));

            if (!menuItem.isAvailable()) {
                throw new BadRequestException("Menu item is currently unavailable: " + menuItem.getName());
            }

            BigDecimal lineTotal = menuItem.getPrice()
                    .multiply(BigDecimal.valueOf(itemReq.getQuantity()))
                    .setScale(2, RoundingMode.HALF_UP);
            totalAmount = totalAmount.add(lineTotal);

            snapshots.add(OrderItemSnapshot.builder()
                    .menuItemId(menuItem.getId())
                    .name(menuItem.getName())
                    .priceAtOrder(menuItem.getPrice())
                    .quantity(itemReq.getQuantity())
                    .build());
        }

        Order order = Order.builder()
                .customerId(customer.getId())
                .customerEmail(customer.getEmail())
                .items(snapshots)
                .totalAmount(totalAmount.setScale(2, RoundingMode.HALF_UP))
                .status(OrderStatus.PLACED)
                .deliveryAddress(request.getDeliveryAddress().trim())
                .build();

        return OrderResponse.from(orderRepository.save(order));
    }

    public List<OrderResponse> getOrdersForCustomer(String customerEmail) {
        User customer = userRepository.findByEmail(customerEmail.toLowerCase().trim())
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found: " + customerEmail));
        return orderRepository.findByCustomerIdOrderByCreatedAtDesc(customer.getId())
                .stream()
                .map(OrderResponse::from)
                .toList();
    }

    public List<OrderResponse> getAllOrders(OrderStatus status) {
        List<Order> orders = (status != null)
                ? orderRepository.findByStatusOrderByCreatedAtDesc(status)
                : orderRepository.findAllByOrderByCreatedAtDesc();
        return orders.stream().map(OrderResponse::from).toList();
    }

    public OrderResponse getOrderById(String orderId, String requesterEmail, boolean isAdmin) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Order not found: " + orderId));
        if (!isAdmin && !order.getCustomerEmail().equalsIgnoreCase(requesterEmail)) {
            throw new AccessDeniedException("You do not have permission to view this order");
        }
        return OrderResponse.from(order);
    }

    public OrderResponse updateStatus(String orderId, OrderStatus newStatus) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Order not found: " + orderId));
        order.setStatus(newStatus);
        return OrderResponse.from(orderRepository.save(order));
    }
}
