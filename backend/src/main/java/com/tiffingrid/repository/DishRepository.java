package com.tiffingrid.repository;

import com.tiffingrid.model.Dish;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.data.mongodb.repository.Query;

import java.util.List;

public interface DishRepository extends MongoRepository<Dish, String> {

    @Query("{ 'isAvailable': true }")
    List<Dish> findAvailableDishes();
}
