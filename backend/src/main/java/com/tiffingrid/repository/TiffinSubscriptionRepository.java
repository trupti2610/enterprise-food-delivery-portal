package com.tiffingrid.repository;

import com.tiffingrid.model.TiffinSubscription;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.List;

public interface TiffinSubscriptionRepository extends MongoRepository<TiffinSubscription, String> {

    List<TiffinSubscription> findByCustomerIdOrderByCreatedAtDesc(String customerId);

    List<TiffinSubscription> findByStatus(TiffinSubscription.SubscriptionStatus status);
}
