package com.example.demo;

import org.springframework.boot.SpringApplication;

public class TestFoodDeliveryPortalApplication {

	public static void main(String[] args) {
		SpringApplication.from(FoodDeliveryPortalApplication::main).with(TestcontainersConfiguration.class).run(args);
	}

}
