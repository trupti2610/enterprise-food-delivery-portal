package com.fooddelivery.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.mongodb.core.mapping.Field;
import org.springframework.data.mongodb.core.mapping.FieldType;

import java.math.BigDecimal;

/**
 * Embedded snapshot of a menu item captured at order placement time.
 * Preserves historical item name and price even if the catalog item changes later.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class OrderItemSnapshot {

    private String menuItemId;

    private String name;

    @Field(targetType = FieldType.DECIMAL128)
    private BigDecimal priceAtOrder;

    private int quantity;
}
