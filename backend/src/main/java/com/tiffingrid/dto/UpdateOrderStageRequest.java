package com.tiffingrid.dto;

import com.tiffingrid.model.FoodOrder;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class UpdateOrderStageRequest {

    @NotNull(message = "Order stage is required")
    private FoodOrder.OrderStage orderStage;
}
