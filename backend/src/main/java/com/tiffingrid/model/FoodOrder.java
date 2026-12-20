package com.tiffingrid.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@Document(collection = "food_orders")
public class FoodOrder {

    @Id
    private String id;

    private String customerId;

    private String customerEmail;

    @Builder.Default
    private List<OrderedDishLine> items = new ArrayList<>();

    private BigDecimal grandTotal;

    private OrderStage orderStage;

    private String paymentReference;

    private String paymentStatus;

    private String dropAddress;

    @CreatedDate
    private Instant placedAt;

    public enum OrderStage {
        PENDING_PAYMENT,
        RECEIVED,
        IN_KITCHEN,
        DISPATCHED,
        COMPLETED,
        CANCELLED,
        PAYMENT_FAILED
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class OrderedDishLine {
        private String dishId;
        private String dishTitle;
        private BigDecimal lockedPrice;
        private int qty;
        private String spiceNote;
    }
}
