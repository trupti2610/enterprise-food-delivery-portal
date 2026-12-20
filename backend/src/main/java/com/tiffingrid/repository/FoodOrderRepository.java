package com.tiffingrid.repository;

import com.tiffingrid.model.FoodOrder;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.List;
import java.util.Optional;

public interface FoodOrderRepository extends MongoRepository<FoodOrder, String> {

    List<FoodOrder> findByCustomerIdOrderByPlacedAtDesc(String customerId);

    Optional<FoodOrder> findByPaymentReference(String paymentReference);
}
