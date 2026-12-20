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
public class DishResponse {

    private String id;
    private String title;
    private String summary;
    private BigDecimal unitPrice;
    private String cuisineCategory;
    private int prepMinutes;
    private List<String> dietaryTags;
    private Boolean isAvailable;
    private int dailyStock;
}
