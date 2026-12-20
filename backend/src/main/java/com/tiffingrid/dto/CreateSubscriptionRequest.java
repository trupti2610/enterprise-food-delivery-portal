package com.tiffingrid.dto;

import com.tiffingrid.model.TiffinSubscription;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class CreateSubscriptionRequest {

    @NotNull(message = "Plan type is required")
    private TiffinSubscription.PlanType planType;

    @NotNull(message = "Meal slot is required")
    private TiffinSubscription.MealSlot mealSlot;

    @NotEmpty(message = "Select at least one preferred dish")
    private List<String> preferredDishIds;

    @NotBlank(message = "Delivery address is required")
    private String deliveryAddress;

    private LocalDate startDate;
}
