package com.tiffingrid.dto;

import com.tiffingrid.model.FoodOrder;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class OrderEvent {

    private String eventType;
    private FoodOrder order;
    private Instant timestamp;
}
