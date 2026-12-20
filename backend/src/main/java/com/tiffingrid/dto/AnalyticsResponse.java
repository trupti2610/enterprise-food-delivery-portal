package com.tiffingrid.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AnalyticsResponse {

    private BigDecimal totalRevenue;
    private long totalOrders;
    private long activeKitchenOrders;
    private List<TopSellingDish> topSellingDishes;

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class TopSellingDish {
        private String dishId;
        private String dishTitle;
        private long totalQty;
        private BigDecimal revenue;
    }
}
