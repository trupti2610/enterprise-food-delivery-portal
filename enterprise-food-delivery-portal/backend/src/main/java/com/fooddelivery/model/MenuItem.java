package com.fooddelivery.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.index.CompoundIndexes;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;
import org.springframework.data.mongodb.core.mapping.Field;
import org.springframework.data.mongodb.core.mapping.FieldType;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Document(collection = "menu_items")
@CompoundIndexes({
    @CompoundIndex(name = "idx_menu_category_available", def = "{'category': 1, 'available': 1}"),
    @CompoundIndex(name = "idx_menu_tags_available", def = "{'tags': 1, 'available': 1}")
})
public class MenuItem {

    @Id
    private String id;

    private String name;

    private String description;

    @Field(targetType = FieldType.DECIMAL128)
    private BigDecimal price;

    @Indexed
    private String category;

    private String imageUrl;

    @Builder.Default
    private List<String> tags = new ArrayList<>();

    @Builder.Default
    private boolean available = true;
}
