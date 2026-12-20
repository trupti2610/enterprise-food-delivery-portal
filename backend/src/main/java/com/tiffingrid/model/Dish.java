package com.tiffingrid.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.annotation.Version;
import org.springframework.data.mongodb.core.mapping.Document;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@Document(collection = "dishes")
public class Dish {

    @Id
    private String id;

    private String title;

    private String summary;

    private BigDecimal unitPrice;

    private String cuisineCategory;

    private int prepMinutes;

    @Builder.Default
    private List<String> dietaryTags = new ArrayList<>();

    private boolean isAvailable;

    private int dailyStock;

    @Version
    private Long version;
}
