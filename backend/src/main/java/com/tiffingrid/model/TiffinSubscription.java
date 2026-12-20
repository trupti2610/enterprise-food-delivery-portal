package com.tiffingrid.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@Document(collection = "subscriptions")
public class TiffinSubscription {

    @Id
    private String id;

    private String customerId;

    private String customerEmail;

    private PlanType planType;

    private MealSlot mealSlot;

    @Builder.Default
    private List<String> preferredDishIds = new ArrayList<>();

    @Builder.Default
    private List<LocalDate> skippedDates = new ArrayList<>();

    private String deliveryAddress;

    private SubscriptionStatus status;

    private LocalDate startDate;

    @CreatedDate
    private Instant createdAt;

    public enum PlanType {
        WEEKLY_5_DAYS,
        WEEKLY_7_DAYS
    }

    public enum MealSlot {
        LUNCH,
        DINNER
    }

    public enum SubscriptionStatus {
        ACTIVE,
        PAUSED,
        CANCELLED
    }
}
