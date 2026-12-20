package com.tiffingrid.repository;

import com.tiffingrid.model.FoodOrder;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.List;

public interface FoodOrderRepository extends MongoRepository<FoodOrder, String> {

    List<FoodOrder> findByCustomerIdOrderByPlacedAtDesc(String customerId);
}
