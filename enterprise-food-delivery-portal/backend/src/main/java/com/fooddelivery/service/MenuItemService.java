package com.fooddelivery.service;

import com.fooddelivery.dto.request.MenuItemRequest;
import com.fooddelivery.dto.response.MenuItemResponse;
import com.fooddelivery.exception.ResourceNotFoundException;
import com.fooddelivery.model.MenuItem;
import com.fooddelivery.repository.MenuItemRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
@RequiredArgsConstructor
public class MenuItemService {

    private final MenuItemRepository menuItemRepository;

    public List<MenuItemResponse> getMenuItems(String category, String tag, boolean includeUnavailable) {
        boolean hasCategory = category != null && !category.isBlank();
        boolean hasTag = tag != null && !tag.isBlank();
        String normalizedCategory = hasCategory ? category.trim() : null;
        String normalizedTag = hasTag ? tag.trim().toLowerCase() : null;

        List<MenuItem> items;
        if (hasCategory && hasTag) {
            items = includeUnavailable
                    ? menuItemRepository.findByCategoryAndTag(normalizedCategory, normalizedTag)
                    : menuItemRepository.findAvailableByCategoryAndTag(normalizedCategory, normalizedTag);
        } else if (hasCategory) {
            items = includeUnavailable
                    ? menuItemRepository.findByCategoryIgnoreCase(normalizedCategory)
                    : menuItemRepository.findByCategoryIgnoreCaseAndAvailableTrue(normalizedCategory);
        } else if (hasTag) {
            items = includeUnavailable
                    ? menuItemRepository.findByTag(normalizedTag)
                    : menuItemRepository.findAvailableByTag(normalizedTag);
        } else {
            items = includeUnavailable
                    ? menuItemRepository.findAll()
                    : menuItemRepository.findByAvailableTrue();
        }

        return items.stream().map(MenuItemResponse::from).toList();
    }

    public MenuItemResponse getById(String id) {
        MenuItem item = menuItemRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Menu item not found: " + id));
        return MenuItemResponse.from(item);
    }

    public MenuItemResponse create(MenuItemRequest request) {
        MenuItem item = MenuItem.builder()
                .name(request.getName().trim())
                .description(request.getDescription().trim())
                .price(request.getPrice())
                .category(request.getCategory().trim())
                .imageUrl(request.getImageUrl())
                .tags(normalizeTags(request.getTags()))
                .available(request.isAvailable())
                .build();
        return MenuItemResponse.from(menuItemRepository.save(item));
    }

    public MenuItemResponse update(String id, MenuItemRequest request) {
        MenuItem item = menuItemRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Menu item not found: " + id));

        item.setName(request.getName().trim());
        item.setDescription(request.getDescription().trim());
        item.setPrice(request.getPrice());
        item.setCategory(request.getCategory().trim());
        item.setImageUrl(request.getImageUrl());
        item.setTags(normalizeTags(request.getTags()));
        item.setAvailable(request.isAvailable());

        return MenuItemResponse.from(menuItemRepository.save(item));
    }

    public void delete(String id) {
        if (!menuItemRepository.existsById(id)) {
            throw new ResourceNotFoundException("Menu item not found: " + id);
        }
        menuItemRepository.deleteById(id);
    }

    private List<String> normalizeTags(List<String> tags) {
        if (tags == null) {
            return List.of();
        }
        return tags.stream()
                .filter(t -> t != null && !t.isBlank())
                .map(t -> t.trim().toLowerCase())
                .distinct()
                .toList();
    }
}
