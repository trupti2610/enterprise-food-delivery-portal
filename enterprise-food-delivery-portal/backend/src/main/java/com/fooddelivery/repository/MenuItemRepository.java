package com.fooddelivery.repository;

import com.fooddelivery.model.MenuItem;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.data.mongodb.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface MenuItemRepository extends MongoRepository<MenuItem, String> {

    List<MenuItem> findByAvailableTrue();

    List<MenuItem> findByCategoryIgnoreCase(String category);

    List<MenuItem> findByCategoryIgnoreCaseAndAvailableTrue(String category);

    @Query("{ 'tags': ?0 }")
    List<MenuItem> findByTag(String tag);

    @Query("{ 'tags': ?0, 'available': true }")
    List<MenuItem> findAvailableByTag(String tag);

    @Query("{ 'category': { $regex: ?0, $options: 'i' }, 'tags': ?1 }")
    List<MenuItem> findByCategoryAndTag(String category, String tag);

    @Query("{ 'category': { $regex: ?0, $options: 'i' }, 'tags': ?1, 'available': true }")
    List<MenuItem> findAvailableByCategoryAndTag(String category, String tag);
}
