package com.fooddelivery.config;

import com.fooddelivery.model.MenuItem;
import com.fooddelivery.model.Role;
import com.fooddelivery.model.User;
import com.fooddelivery.repository.MenuItemRepository;
import com.fooddelivery.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.List;

@Slf4j
@Component
@RequiredArgsConstructor
@ConditionalOnProperty(name = "app.seed.enabled", havingValue = "true", matchIfMissing = true)
public class DataSeeder implements CommandLineRunner {

    private final UserRepository userRepository;
    private final MenuItemRepository menuItemRepository;
    private final PasswordEncoder passwordEncoder;

    @Override
    public void run(String... args) {
        seedUsers();
        seedMenuItems();
    }

    private void seedUsers() {
        if (userRepository.count() > 0) {
            log.info("Users collection already populated; skipping user seed.");
            return;
        }

        User admin = User.builder()
                .email("admin@food.com")
                .password(passwordEncoder.encode("admin123"))
                .fullName("Portal Admin")
                .role(Role.ROLE_ADMIN)
                .build();

        User customer = User.builder()
                .email("user@food.com")
                .password(passwordEncoder.encode("user123"))
                .fullName("Alex Customer")
                .role(Role.ROLE_CUSTOMER)
                .build();

        userRepository.saveAll(List.of(admin, customer));
        log.info("Seeded 2 default users: admin@food.com, user@food.com");
    }

    private void seedMenuItems() {
        if (menuItemRepository.count() > 0) {
            log.info("Menu items collection already populated; skipping menu seed.");
            return;
        }

        List<MenuItem> items = List.of(
                MenuItem.builder()
                        .name("Truffle Smash Burger")
                        .description("Double seared Angus beef patty, aged cheddar, caramelized shallots, and black truffle aioli on a toasted brioche bun.")
                        .price(new BigDecimal("14.99"))
                        .category("Burgers")
                        .imageUrl("https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=800&auto=format&fit=crop&q=80")
                        .tags(List.of("popular", "chef-special"))
                        .available(true)
                        .build(),
                MenuItem.builder()
                        .name("Spicy Crispy Chicken Burger")
                        .description("Buttermilk fried chicken breast glazed with hot honey, dill pickles, and crunchy slaw on a potato roll.")
                        .price(new BigDecimal("13.49"))
                        .category("Burgers")
                        .imageUrl("https://images.unsplash.com/photo-1625813506062-0aeb1d7a094b?w=800&auto=format&fit=crop&q=80")
                        .tags(List.of("spicy", "popular"))
                        .available(true)
                        .build(),
                MenuItem.builder()
                        .name("Margherita Wood-Fired Pizza")
                        .description("San Marzano tomato sauce, fresh buffalo mozzarella, sweet basil, and extra-virgin olive oil on a 48-hour sourdough crust.")
                        .price(new BigDecimal("15.99"))
                        .category("Pizza")
                        .imageUrl("https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=800&auto=format&fit=crop&q=80")
                        .tags(List.of("vegetarian", "popular"))
                        .available(true)
                        .build(),
                MenuItem.builder()
                        .name("Diavola Pepperoni Pizza")
                        .description("Charred cup-and-char pepperoni, Calabrian chili flakes, smoked provolone, and oregano over crushed tomato sauce.")
                        .price(new BigDecimal("17.99"))
                        .category("Pizza")
                        .imageUrl("https://images.unsplash.com/photo-1628840042765-356cda07504e?w=800&auto=format&fit=crop&q=80")
                        .tags(List.of("spicy", "chef-special"))
                        .available(true)
                        .build(),
                MenuItem.builder()
                        .name("Harvest Buddha Bowl")
                        .description("Tri-color quinoa, roasted sweet potato, crispy chickpeas, avocado, baby kale, and lemon-tahini dressing.")
                        .price(new BigDecimal("12.99"))
                        .category("Bowls")
                        .imageUrl("https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=800&auto=format&fit=crop&q=80")
                        .tags(List.of("vegan", "gluten-free", "healthy"))
                        .available(true)
                        .build(),
                MenuItem.builder()
                        .name("Penne Arrabbiata")
                        .description("Bronze-die penne tossed in fiery garlic-chili tomato sauce, finished with parsley and toasted breadcrumbs.")
                        .price(new BigDecimal("13.99"))
                        .category("Pasta")
                        .imageUrl("https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=800&auto=format&fit=crop&q=80")
                        .tags(List.of("vegan", "spicy"))
                        .available(true)
                        .build(),
                MenuItem.builder()
                        .name("Classic Espresso Tiramisu")
                        .description("Mascarpone mousse layered with espresso-soaked savoiardi biscuits and dusted with Dutch-process cocoa.")
                        .price(new BigDecimal("8.49"))
                        .category("Desserts")
                        .imageUrl("https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?w=800&auto=format&fit=crop&q=80")
                        .tags(List.of("vegetarian", "popular"))
                        .available(true)
                        .build(),
                MenuItem.builder()
                        .name("Mango Passionfruit Cooler")
                        .description("Chilled Alphonso mango puree blended with fresh passionfruit, lime zest, sparkling water, and mint leaves.")
                        .price(new BigDecimal("5.99"))
                        .category("Beverages")
                        .imageUrl("https://images.unsplash.com/photo-1546173159-315724a31696?w=800&auto=format&fit=crop&q=80")
                        .tags(List.of("vegan", "gluten-free", "dairy-free"))
                        .available(true)
                        .build()
        );

        menuItemRepository.saveAll(items);
        log.info("Seeded {} default menu items.", items.size());
    }
}
