package com.tiffingrid.service;

import com.tiffingrid.dto.AnalyticsResponse;
import com.tiffingrid.model.FoodOrder;
import lombok.RequiredArgsConstructor;
import org.bson.Document;
import org.bson.types.Decimal128;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.aggregation.Aggregation;
import org.springframework.data.mongodb.core.aggregation.AggregationResults;
import org.springframework.data.mongodb.core.aggregation.ArithmeticOperators;
import org.springframework.data.mongodb.core.aggregation.ConvertOperators;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;

@Service
@RequiredArgsConstructor
public class AnalyticsService {

    private static final String ORDERS_COLLECTION = "food_orders";
    private static final List<String> ACTIVE_STAGES = List.of(
            FoodOrder.OrderStage.RECEIVED.name(),
            FoodOrder.OrderStage.IN_KITCHEN.name(),
            FoodOrder.OrderStage.DISPATCHED.name()
    );
    private static final List<String> NON_REVENUE_STAGES = List.of(
            FoodOrder.OrderStage.CANCELLED.name(),
            FoodOrder.OrderStage.PENDING_PAYMENT.name(),
            FoodOrder.OrderStage.PAYMENT_FAILED.name()
    );

    private final MongoTemplate mongoTemplate;

    public AnalyticsResponse getKitchenAnalytics() {
        long totalOrders = mongoTemplate.count(new Query(), FoodOrder.class);
        long activeKitchenOrders = mongoTemplate.count(
                Query.query(Criteria.where("orderStage").in(ACTIVE_STAGES)),
                FoodOrder.class
        );

        BigDecimal totalRevenue = computeTotalRevenue();
        List<AnalyticsResponse.TopSellingDish> topSellingDishes = computeTopSellingDishes();

        return AnalyticsResponse.builder()
                .totalRevenue(totalRevenue)
                .totalOrders(totalOrders)
                .activeKitchenOrders(activeKitchenOrders)
                .topSellingDishes(topSellingDishes)
                .build();
    }

    private BigDecimal computeTotalRevenue() {
        Aggregation revenueAgg = Aggregation.newAggregation(
                Aggregation.match(Criteria.where("orderStage").nin(NON_REVENUE_STAGES)),
                Aggregation.project()
                        .and(ConvertOperators.ToDecimal.toDecimal("$grandTotal")).as("amount"),
                Aggregation.group().sum("amount").as("totalRevenue")
        );

        AggregationResults<Document> results =
                mongoTemplate.aggregate(revenueAgg, ORDERS_COLLECTION, Document.class);
        Document doc = results.getUniqueMappedResult();
        if (doc == null) {
            return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        }
        return toBigDecimal(doc.get("totalRevenue"));
    }

    private List<AnalyticsResponse.TopSellingDish> computeTopSellingDishes() {
        Aggregation topDishesAgg = Aggregation.newAggregation(
                Aggregation.match(Criteria.where("orderStage").nin(NON_REVENUE_STAGES)),
                Aggregation.unwind("items"),
                Aggregation.project()
                        .and("items.dishId").as("dishId")
                        .and("items.dishTitle").as("dishTitle")
                        .and("items.qty").as("qty")
                        .and(ArithmeticOperators.Multiply.valueOf(
                                ConvertOperators.ToDecimal.toDecimal("$items.lockedPrice")
                        ).multiplyBy("$items.qty")).as("lineRevenue"),
                Aggregation.group("dishId", "dishTitle")
                        .sum("qty").as("totalQty")
                        .sum("lineRevenue").as("revenue"),
                Aggregation.sort(Sort.by(
                        Sort.Order.desc("totalQty"),
                        Sort.Order.desc("revenue")
                )),
                Aggregation.limit(5)
        );

        AggregationResults<Document> results =
                mongoTemplate.aggregate(topDishesAgg, ORDERS_COLLECTION, Document.class);

        return results.getMappedResults().stream()
                .map(doc -> {
                    Document idDoc = doc.get("_id", Document.class);
                    String dishId = idDoc != null ? idDoc.getString("dishId") : "";
                    String dishTitle = idDoc != null ? idDoc.getString("dishTitle") : "Unknown";
                    Number qtyNum = doc.get("totalQty", Number.class);
                    long totalQty = qtyNum != null ? qtyNum.longValue() : 0L;
                    BigDecimal revenue = toBigDecimal(doc.get("revenue"));
                    return AnalyticsResponse.TopSellingDish.builder()
                            .dishId(dishId)
                            .dishTitle(dishTitle)
                            .totalQty(totalQty)
                            .revenue(revenue)
                            .build();
                })
                .toList();
    }

    private BigDecimal toBigDecimal(Object raw) {
        if (raw == null) {
            return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        }
        if (raw instanceof Decimal128 decimal128) {
            return decimal128.bigDecimalValue().setScale(2, RoundingMode.HALF_UP);
        }
        if (raw instanceof BigDecimal bigDecimal) {
            return bigDecimal.setScale(2, RoundingMode.HALF_UP);
        }
        if (raw instanceof Number number) {
            return BigDecimal.valueOf(number.doubleValue()).setScale(2, RoundingMode.HALF_UP);
        }
        return new BigDecimal(raw.toString()).setScale(2, RoundingMode.HALF_UP);
    }
}
