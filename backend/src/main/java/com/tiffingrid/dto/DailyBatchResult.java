package com.tiffingrid.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DailyBatchResult {

    private LocalDate runDate;
    private int dishesStockReset;
    private int subscriptionsEvaluated;
    private int ordersGenerated;
    private int skippedCount;
}
