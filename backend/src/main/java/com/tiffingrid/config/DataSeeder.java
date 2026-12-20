package com.tiffingrid.config;

import com.tiffingrid.model.Account;
import com.tiffingrid.model.Dish;
import com.tiffingrid.repository.AccountRepository;
import com.tiffingrid.repository.DishRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.List;

@Slf4j
@Component
@RequiredArgsConstructor
public class DataSeeder implements CommandLineRunner {

    private final AccountRepository accountRepository;
    private final DishRepository dishRepository;

    @Override
    public void run(String... args) {
        if (accountRepository.count() > 0) {
            return;
        }

        PasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

        Account admin = Account.builder()
                .email("admin@tiffingrid.io")
                .password(passwordEncoder.encode("Admin@123"))
                .fullName("Kitchen Admin")
                .role(Account.Role.KITCHEN_ADMIN)
                .build();

        Account customer = Account.builder()
                .email("customer@tiffingrid.io")
                .password(passwordEncoder.encode("Cust@123"))
                .fullName("Sample Customer")
                .role(Account.Role.CUSTOMER)
                .build();

        accountRepository.saveAll(List.of(admin, customer));

        if (dishRepository.count() == 0) {
            List<Dish> sampleDishes = List.of(
                    Dish.builder()
                            .title("Homestyle Dal Tadka Thali")
                            .summary("Yellow lentils tempered with cumin and garlic, served with jeera rice, 2 phulkas, and kachumber salad.")
                            .unitPrice(new BigDecimal("12.99"))
                            .cuisineCategory("North Indian")
                            .prepMinutes(25)
                            .dietaryTags(List.of("vegetarian", "high-protein"))
                            .isAvailable(true)
                            .dailyStock(25)
                            .build(),
                    Dish.builder()
                            .title("Paneer Tikka Masala Box")
                            .summary("Char-grilled cottage cheese cubes simmered in a rich tomato-cashew gravy with fragrant basmati rice.")
                            .unitPrice(new BigDecimal("14.49"))
                            .cuisineCategory("North Indian")
                            .prepMinutes(30)
                            .dietaryTags(List.of("vegetarian", "gluten-free"))
                            .isAvailable(true)
                            .dailyStock(25)
                            .build(),
                    Dish.builder()
                            .title("Masala Dosa & Sambar Combo")
                            .summary("Crisp fermented rice crepe filled with spiced potato masala, paired with lentil sambar and coconut chutney.")
                            .unitPrice(new BigDecimal("11.49"))
                            .cuisineCategory("South Indian")
                            .prepMinutes(20)
                            .dietaryTags(List.of("vegan", "gluten-free"))
                            .isAvailable(true)
                            .dailyStock(25)
                            .build(),
                    Dish.builder()
                            .title("Hyderabadi Chicken Biryani")
                            .summary("Slow-cooked saffron basmati rice layered with marinated chicken, caramelized onions, and cooling raita.")
                            .unitPrice(new BigDecimal("15.99"))
                            .cuisineCategory("Biryani")
                            .prepMinutes(35)
                            .dietaryTags(List.of("halal", "gluten-free", "spicy"))
                            .isAvailable(true)
                            .dailyStock(25)
                            .build(),
                    Dish.builder()
                            .title("Malabar Veg Korma Tiffin")
                            .summary("Seasonal vegetables braised in a mildly spiced coconut milk curry served with soft appams.")
                            .unitPrice(new BigDecimal("13.25"))
                            .cuisineCategory("Coastal")
                            .prepMinutes(28)
                            .dietaryTags(List.of("vegan", "dairy-free", "mild"))
                            .isAvailable(true)
                            .dailyStock(25)
                            .build(),
                    Dish.builder()
                            .title("Tandoori Grilled Chicken Bowl")
                            .summary("Smoky spiced chicken thighs over herb quinoa, roasted peppers, pickled onions, and mint yogurt drizzle.")
                            .unitPrice(new BigDecimal("14.99"))
                            .cuisineCategory("Bowls")
                            .prepMinutes(22)
                            .dietaryTags(List.of("high-protein", "low-carb", "gluten-free"))
                            .isAvailable(true)
                            .dailyStock(25)
                            .build()
            );

            dishRepository.saveAll(sampleDishes);
        }

        log.info("Seeded default accounts and sample dishes for TiffinGrid.");
    }
}
