package com.tiffingrid.controller;

import com.tiffingrid.dto.DishRequest;
import com.tiffingrid.dto.DishResponse;
import com.tiffingrid.service.DishService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/dishes")
@RequiredArgsConstructor
public class DishController {

    private final DishService service;

    @GetMapping
    public List<DishResponse> availableDishes() {
        return service.listAvailable();
    }

    @GetMapping("/all")
    @PreAuthorize("hasRole('KITCHEN_ADMIN')")
    public List<DishResponse> allDishes() {
        return service.listAll();
    }

    @GetMapping("/{dishId}")
    public DishResponse oneDish(@PathVariable String dishId) {
        return service.findById(dishId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('KITCHEN_ADMIN')")
    public DishResponse addDish(@Valid @RequestBody DishRequest body) {
        return service.create(body);
    }

    @PutMapping("/{dishId}")
    @PreAuthorize("hasRole('KITCHEN_ADMIN')")
    public DishResponse editDish(@PathVariable String dishId, @Valid @RequestBody DishRequest body) {
        return service.update(dishId, body);
    }

    @DeleteMapping("/{dishId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasRole('KITCHEN_ADMIN')")
    public void removeDish(@PathVariable String dishId) {
        service.delete(dishId);
    }
}
