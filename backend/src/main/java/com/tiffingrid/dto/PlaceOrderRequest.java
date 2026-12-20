package com.tiffingrid.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class PlaceOrderRequest {

    @NotEmpty(message = "Order must contain at least one dish")
    @Valid
    private List<OrderLineRequest> items;

    @NotBlank(message = "Drop address is required")
    private String dropAddress;

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class OrderLineRequest {

        @NotBlank(message = "Dish ID is required")
        private String dishId;

        @Min(value = 1, message = "Quantity must be at least 1")
        private int qty;

        private String spiceNote;
    }
}
