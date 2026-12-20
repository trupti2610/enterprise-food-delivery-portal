package com.tiffingrid;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tiffingrid.dto.LoginRequest;
import com.tiffingrid.dto.SignupRequest;
import com.tiffingrid.dto.UpdateOrderStageRequest;
import com.tiffingrid.model.FoodOrder;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.testcontainers.containers.MongoDBContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class OrderFlowIT {

    @Container
    static final MongoDBContainer MONGO = new MongoDBContainer("mongo:7.0");

    @DynamicPropertySource
    static void mongoProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.data.mongodb.uri", MONGO::getReplicaSetUrl);
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void signupLoginRbacAndOrderStageLifecycle() throws Exception {
        // 1. Signup a fresh customer
        SignupRequest signup = new SignupRequest("flowuser@tiffingrid.io", "Pass@1234", "Flow Customer");
        MvcResult signupRes = mockMvc.perform(post("/api/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(signup)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(jsonPath("$.role").value("CUSTOMER"))
                .andReturn();

        String signupToken = objectMapper.readTree(signupRes.getResponse().getContentAsString())
                .get("token").asText();
        assertFalse(signupToken.isBlank());

        // 2. Login as customer and admin to verify JWT generation
        String customerToken = loginAndExtractToken("flowuser@tiffingrid.io", "Pass@1234");
        String adminToken = loginAndExtractToken("admin@tiffingrid.io", "Admin@123");

        // 3. Fetch public menu and pick the first available dish
        MvcResult menuRes = mockMvc.perform(get("/api/dishes"))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode dishes = objectMapper.readTree(menuRes.getResponse().getContentAsString());
        assertTrue(dishes.isArray() && !dishes.isEmpty());

        String dishId = dishes.get(0).get("id").asText();
        BigDecimal livePrice = dishes.get(0).get("unitPrice").decimalValue().setScale(2, RoundingMode.HALF_UP);
        int qty = 2;
        BigDecimal expectedTotal = livePrice.multiply(BigDecimal.valueOf(qty)).setScale(2, RoundingMode.HALF_UP);

        // 4. Place order as customer (with spoofed price fields ignored by server)
        Map<String, Object> orderPayload = Map.of(
                "dropAddress", "88 Residency Road",
                "items", List.of(Map.of(
                        "dishId", dishId,
                        "qty", qty,
                        "spiceNote", "medium",
                        "lockedPrice", 0.01,
                        "unitPrice", 0.01
                ))
        );

        MvcResult orderRes = mockMvc.perform(post("/api/orders")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + customerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(orderPayload)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.orderStage").value("RECEIVED"))
                .andReturn();

        JsonNode createdOrder = objectMapper.readTree(orderRes.getResponse().getContentAsString());
        String orderId = createdOrder.get("id").asText();
        BigDecimal actualTotal = createdOrder.get("grandTotal").decimalValue().setScale(2, RoundingMode.HALF_UP);
        BigDecimal lockedPrice = createdOrder.get("items").get(0).get("lockedPrice").decimalValue()
                .setScale(2, RoundingMode.HALF_UP);

        assertEquals(expectedTotal, actualTotal);
        assertEquals(livePrice, lockedPrice);

        // 5. Customer attempts to update order stage -> 403 Forbidden
        UpdateOrderStageRequest stageUpdate = new UpdateOrderStageRequest(FoodOrder.OrderStage.IN_KITCHEN);
        mockMvc.perform(patch("/api/orders/{id}/stage", orderId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + customerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(stageUpdate)))
                .andExpect(status().isForbidden());

        // 6. Kitchen admin updates order stage -> 200 OK
        mockMvc.perform(patch("/api/orders/{id}/stage", orderId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(stageUpdate)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.orderStage").value("IN_KITCHEN"));

        // 7. Customer verifies updated stage via /api/orders/mine
        mockMvc.perform(get("/api/orders/mine")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + customerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(orderId))
                .andExpect(jsonPath("$[0].orderStage").value("IN_KITCHEN"));
    }

    private String loginAndExtractToken(String email, String password) throws Exception {
        LoginRequest req = new LoginRequest(email, password);
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andReturn();

        return objectMapper.readTree(result.getResponse().getContentAsString()).get("token").asText();
    }
}
