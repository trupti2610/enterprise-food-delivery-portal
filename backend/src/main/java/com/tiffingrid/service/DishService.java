package com.tiffingrid.service;

import com.tiffingrid.dto.DishRequest;
import com.tiffingrid.dto.DishResponse;
import com.tiffingrid.model.Dish;
import com.tiffingrid.repository.DishRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;

@Service
@RequiredArgsConstructor
public class DishService {

    private final DishRepository dishRepository;

    public List<DishResponse> listAvailable() {
        return dishRepository.findAvailableDishes().stream()
                .map(this::mapToResponse)
                .toList();
    }

    public List<DishResponse> listAll() {
        return dishRepository.findAll().stream()
                .map(this::mapToResponse)
                .toList();
    }

    public DishResponse findById(String dishId) {
        return mapToResponse(requireDish(dishId));
    }

    public DishResponse create(DishRequest req) {
        Dish dish = Dish.builder()
                .title(req.getTitle().trim())
                .summary(req.getSummary().trim())
                .unitPrice(req.getUnitPrice().setScale(2, RoundingMode.HALF_UP))
                .cuisineCategory(req.getCuisineCategory().trim())
                .prepMinutes(req.getPrepMinutes())
                .dietaryTags(copyTags(req.getDietaryTags()))
                .isAvailable(req.getIsAvailable() == null || req.getIsAvailable())
                .dailyStock(req.getDailyStock() != null ? req.getDailyStock() : 25)
                .build();
        return mapToResponse(dishRepository.save(dish));
    }

    public DishResponse update(String dishId, DishRequest req) {
        Dish dish = requireDish(dishId);
        dish.setTitle(req.getTitle().trim());
        dish.setSummary(req.getSummary().trim());
        dish.setUnitPrice(req.getUnitPrice().setScale(2, RoundingMode.HALF_UP));
        dish.setCuisineCategory(req.getCuisineCategory().trim());
        dish.setPrepMinutes(req.getPrepMinutes());
        if (req.getDietaryTags() != null) {
            dish.setDietaryTags(copyTags(req.getDietaryTags()));
        }
        if (req.getIsAvailable() != null) {
            dish.setAvailable(req.getIsAvailable());
        }
        if (req.getDailyStock() != null) {
            dish.setDailyStock(req.getDailyStock());
        }
        return mapToResponse(dishRepository.save(dish));
    }

    public void delete(String dishId) {
        Dish dish = requireDish(dishId);
        dishRepository.delete(dish);
    }

    private Dish requireDish(String dishId) {
        return dishRepository.findById(dishId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Dish not found: " + dishId));
    }

    private List<String> copyTags(List<String> tags) {
        return tags == null ? new ArrayList<>() : new ArrayList<>(tags);
    }

    private DishResponse mapToResponse(Dish dish) {
        return DishResponse.builder()
                .id(dish.getId())
                .title(dish.getTitle())
                .summary(dish.getSummary())
                .unitPrice(dish.getUnitPrice())
                .cuisineCategory(dish.getCuisineCategory())
                .prepMinutes(dish.getPrepMinutes())
                .dietaryTags(copyTags(dish.getDietaryTags()))
                .isAvailable(dish.isAvailable())
                .dailyStock(dish.getDailyStock())
                .build();
    }
}
