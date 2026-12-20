package com.tiffingrid;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tiffingrid.dto.CreatePaymentIntentRequest;
import com.tiffingrid.dto.LoginRequest;
import com.tiffingrid.dto.PaymentWebhookRequest;
import com.tiffingrid.dto.SignupRequest;
import com.tiffingrid.dto.UpdateOrderStageRequest;
import com.tiffingrid.model.FoodOrder;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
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

    @Value("${app.payment.webhook-secret}")
    private String webhookSecret;

    @Test
    void signupLoginPaymentRbacAndOrderStageLifecycle() throws Exception {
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
        JsonNode dish = fetchFirstDish();
        String dishId = dish.get("id").asText();
        int initialStock = dish.get("dailyStock").asInt();
        BigDecimal livePrice = dish.get("unitPrice").decimalValue().setScale(2, RoundingMode.HALF_UP);
        int qty = 2;
        BigDecimal expectedTotal = livePrice.multiply(BigDecimal.valueOf(qty)).setScale(2, RoundingMode.HALF_UP);

        // 4. Place order as customer (starts PENDING_PAYMENT & reserves stock; spoofed prices ignored)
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
                .andExpect(jsonPath("$.orderStage").value("PENDING_PAYMENT"))
                .andExpect(jsonPath("$.paymentStatus").value("PENDING"))
                .andReturn();

        JsonNode createdOrder = objectMapper.readTree(orderRes.getResponse().getContentAsString());
        String orderId = createdOrder.get("id").asText();
        BigDecimal actualTotal = createdOrder.get("grandTotal").decimalValue().setScale(2, RoundingMode.HALF_UP);
        BigDecimal lockedPrice = createdOrder.get("items").get(0).get("lockedPrice").decimalValue()
                .setScale(2, RoundingMode.HALF_UP);

        assertEquals(expectedTotal, actualTotal);
        assertEquals(livePrice, lockedPrice);
        assertEquals(initialStock - qty, fetchDishStock(dishId));

        // 5. Create payment intent and confirm via webhook -> RECEIVED
        MvcResult intentRes = mockMvc.perform(post("/api/payments/create-intent")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + customerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreatePaymentIntentRequest(orderId))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.orderPaymentId").isNotEmpty())
                .andExpect(jsonPath("$.clientSecret").isNotEmpty())
                .andReturn();

        String paymentId = objectMapper.readTree(intentRes.getResponse().getContentAsString())
                .get("orderPaymentId").asText();

        PaymentWebhookRequest successWebhook = new PaymentWebhookRequest(
                orderId, paymentId, PaymentWebhookRequest.PaymentEventType.PAYMENT_SUCCEEDED);
        mockMvc.perform(post("/api/payments/webhook")
                        .header("X-Webhook-Secret", webhookSecret)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(successWebhook)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.orderStage").value("RECEIVED"))
                .andExpect(jsonPath("$.paymentStatus").value("SUCCEEDED"));

        // 6. Customer attempts to update order stage -> 403 Forbidden
        UpdateOrderStageRequest stageUpdate = new UpdateOrderStageRequest(FoodOrder.OrderStage.IN_KITCHEN);
        mockMvc.perform(patch("/api/orders/{id}/stage", orderId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + customerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(stageUpdate)))
                .andExpect(status().isForbidden());

        // 7. Kitchen admin updates order stage -> 200 OK
        mockMvc.perform(patch("/api/orders/{id}/stage", orderId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(stageUpdate)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.orderStage").value("IN_KITCHEN"));

        // 8. Customer verifies updated stage via /api/orders/mine
        mockMvc.perform(get("/api/orders/mine")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + customerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(orderId))
                .andExpect(jsonPath("$[0].orderStage").value("IN_KITCHEN"));
    }

    @Test
    void failedPaymentRestoresReservedStockAndRejectsInvalidWebhookSecret() throws Exception {
        String customerToken = loginAndExtractToken("customer@tiffingrid.io", "Cust@123");

        JsonNode dish = fetchFirstDish();
        String dishId = dish.get("id").asText();
        int initialStock = dish.get("dailyStock").asInt();
        int qty = 3;

        Map<String, Object> orderPayload = Map.of(
                "dropAddress", "14 Lavelle Road",
                "items", List.of(Map.of("dishId", dishId, "qty", qty))
        );

        MvcResult orderRes = mockMvc.perform(post("/api/orders")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + customerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(orderPayload)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.orderStage").value("PENDING_PAYMENT"))
                .andReturn();

        String orderId = objectMapper.readTree(orderRes.getResponse().getContentAsString())
                .get("id").asText();

        // Stock must be decremented immediately upon reservation
        assertEquals(initialStock - qty, fetchDishStock(dishId));

        // Bad webhook secret must be rejected with 401
        PaymentWebhookRequest failWebhook = new PaymentWebhookRequest(
                orderId, null, PaymentWebhookRequest.PaymentEventType.PAYMENT_FAILED);
        mockMvc.perform(post("/api/payments/webhook")
                        .header("X-Webhook-Secret", "invalid-secret")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(failWebhook)))
                .andExpect(status().isUnauthorized());

        // Valid PAYMENT_FAILED webhook must restore reserved stock
        mockMvc.perform(post("/api/payments/webhook")
                        .header("X-Webhook-Secret", webhookSecret)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(failWebhook)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.orderStage").value("PAYMENT_FAILED"))
                .andExpect(jsonPath("$.paymentStatus").value("FAILED"));

        assertEquals(initialStock, fetchDishStock(dishId));
    }

    private JsonNode fetchFirstDish() throws Exception {
        MvcResult menuRes = mockMvc.perform(get("/api/dishes"))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode dishes = objectMapper.readTree(menuRes.getResponse().getContentAsString());
        assertTrue(dishes.isArray() && !dishes.isEmpty());
        return dishes.get(0);
    }

    private int fetchDishStock(String dishId) throws Exception {
        MvcResult res = mockMvc.perform(get("/api/dishes/{id}", dishId))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("dailyStock").asInt();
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
