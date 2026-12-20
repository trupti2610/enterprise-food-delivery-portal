package com.tiffingrid.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class DishRequest {

    @NotBlank(message = "Title is required")
    private String title;

    @NotBlank(message = "Summary is required")
    private String summary;

    @NotNull(message = "Unit price is required")
    @DecimalMin(value = "0.01", message = "Unit price must be greater than zero")
    private BigDecimal unitPrice;

    @NotBlank(message = "Cuisine category is required")
    private String cuisineCategory;

    @Min(value = 1, message = "Preparation time must be at least 1 minute")
    private int prepMinutes;

    private List<String> dietaryTags;

    private Boolean isAvailable;

    @Min(value = 0, message = "Daily stock cannot be negative")
    private Integer dailyStock;
}
