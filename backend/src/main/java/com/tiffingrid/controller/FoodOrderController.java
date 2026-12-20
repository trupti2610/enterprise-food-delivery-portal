package com.tiffingrid.controller;

import com.tiffingrid.dto.PlaceOrderRequest;
import com.tiffingrid.dto.UpdateOrderStageRequest;
import com.tiffingrid.model.FoodOrder;
import com.tiffingrid.service.FoodOrderService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/orders")
@RequiredArgsConstructor
public class FoodOrderController {

    private final FoodOrderService service;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public FoodOrder createOrder(@Valid @RequestBody PlaceOrderRequest body, Authentication auth) {
        return service.placeOrder(auth.getName(), body);
    }

    @GetMapping("/mine")
    public List<FoodOrder> myOrders(Authentication auth) {
        return service.listOrdersForCustomer(auth.getName());
    }

    @GetMapping("/all")
    @PreAuthorize("hasRole('KITCHEN_ADMIN')")
    public List<FoodOrder> allOrders() {
        return service.listAllOrders();
    }

    @PatchMapping("/{orderId}/stage")
    @PreAuthorize("hasRole('KITCHEN_ADMIN')")
    public FoodOrder updateStage(
            @PathVariable String orderId,
            @Valid @RequestBody UpdateOrderStageRequest body) {
        return service.changeStage(orderId, body.getOrderStage());
    }
}
