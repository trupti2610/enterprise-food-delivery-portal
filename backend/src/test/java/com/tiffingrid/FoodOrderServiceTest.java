package com.tiffingrid;

import com.tiffingrid.dto.PlaceOrderRequest;
import com.tiffingrid.exception.InsufficientStockException;
import com.tiffingrid.model.Account;
import com.tiffingrid.model.Dish;
import com.tiffingrid.model.FoodOrder;
import com.tiffingrid.repository.AccountRepository;
import com.tiffingrid.repository.DishRepository;
import com.tiffingrid.repository.FoodOrderRepository;
import com.tiffingrid.service.FoodOrderService;
import com.tiffingrid.service.OrderEventPublisher;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class FoodOrderServiceTest {

    @Mock
    private FoodOrderRepository orderRepository;

    @Mock
    private DishRepository dishRepository;

    @Mock
    private AccountRepository accountRepository;

    @Mock
    private OrderEventPublisher orderEventPublisher;

    @InjectMocks
    private FoodOrderService foodOrderService;

    @Test
    void placeOrderCalculatesGrandTotalAndLocksLiveDishPrices() {
        Account customer = Account.builder()
                .id("acc-101")
                .email("buyer@tiffingrid.io")
                .fullName("Test Buyer")
                .role(Account.Role.CUSTOMER)
                .build();

        Dish thali = Dish.builder()
                .id("dish-1")
                .title("Dal Tadka Thali")
                .unitPrice(new BigDecimal("12.50"))
                .isAvailable(true)
                .dailyStock(25)
                .build();

        Dish biryani = Dish.builder()
                .id("dish-2")
                .title("Chicken Biryani")
                .unitPrice(new BigDecimal("15.75"))
                .isAvailable(true)
                .dailyStock(25)
                .build();

        when(accountRepository.findByEmail("buyer@tiffingrid.io")).thenReturn(Optional.of(customer));
        when(dishRepository.findById("dish-1")).thenReturn(Optional.of(thali));
        when(dishRepository.findById("dish-2")).thenReturn(Optional.of(biryani));
        when(dishRepository.save(any(Dish.class))).thenAnswer(inv -> inv.getArgument(0));
        when(orderRepository.save(any(FoodOrder.class))).thenAnswer(inv -> inv.getArgument(0));

        PlaceOrderRequest request = new PlaceOrderRequest(
                List.of(
                        new PlaceOrderRequest.OrderLineRequest("dish-1", 2, "  less oil  "),
                        new PlaceOrderRequest.OrderLineRequest("dish-2", 1, "extra spicy")
                ),
                "  42 MG Road, Bengaluru  "
        );

        FoodOrder saved = foodOrderService.placeOrder("buyer@tiffingrid.io", request);

        ArgumentCaptor<FoodOrder> captor = ArgumentCaptor.forClass(FoodOrder.class);
        verify(orderRepository).save(captor.capture());

        FoodOrder persisted = captor.getValue();
        assertEquals(new BigDecimal("40.75"), saved.getGrandTotal());
        assertEquals(new BigDecimal("40.75"), persisted.getGrandTotal());
        assertEquals(FoodOrder.OrderStage.PENDING_PAYMENT, persisted.getOrderStage());
        assertEquals("PENDING", persisted.getPaymentStatus());
        assertNotNull(persisted.getPaymentReference());
        assertEquals("42 MG Road, Bengaluru", persisted.getDropAddress());
        assertEquals("acc-101", persisted.getCustomerId());
        assertEquals(2, persisted.getItems().size());

        FoodOrder.OrderedDishLine firstLine = persisted.getItems().get(0);
        assertEquals("dish-1", firstLine.getDishId());
        assertEquals("Dal Tadka Thali", firstLine.getDishTitle());
        assertEquals(new BigDecimal("12.50"), firstLine.getLockedPrice());
        assertEquals(2, firstLine.getQty());
        assertEquals("less oil", firstLine.getSpiceNote());

        FoodOrder.OrderedDishLine secondLine = persisted.getItems().get(1);
        assertEquals("dish-2", secondLine.getDishId());
        assertEquals("Chicken Biryani", secondLine.getDishTitle());
        assertEquals(new BigDecimal("15.75"), secondLine.getLockedPrice());
        assertEquals(1, secondLine.getQty());
        assertEquals("extra spicy", secondLine.getSpiceNote());
        assertEquals(23, thali.getDailyStock());
        assertEquals(24, biryani.getDailyStock());
        verify(dishRepository).save(thali);
        verify(dishRepository).save(biryani);
        // ORDER_CREATED SSE event is deferred until payment succeeds in the webhook
        verify(orderEventPublisher, never()).publishOrderCreated(any(FoodOrder.class));
    }

    @Test
    void placeOrderRejectsInsufficientStockWithoutSaving() {
        Account customer = Account.builder()
                .id("acc-103")
                .email("stock@tiffingrid.io")
                .role(Account.Role.CUSTOMER)
                .build();

        Dish lowStockDish = Dish.builder()
                .id("dish-low")
                .title("Paneer Roll")
                .unitPrice(new BigDecimal("9.50"))
                .isAvailable(true)
                .dailyStock(1)
                .build();

        when(accountRepository.findByEmail("stock@tiffingrid.io")).thenReturn(Optional.of(customer));
        when(dishRepository.findById("dish-low")).thenReturn(Optional.of(lowStockDish));

        PlaceOrderRequest request = new PlaceOrderRequest(
                List.of(new PlaceOrderRequest.OrderLineRequest("dish-low", 3, null)),
                "77 Brigade Road"
        );

        assertThrows(
                InsufficientStockException.class,
                () -> foodOrderService.placeOrder("stock@tiffingrid.io", request)
        );

        assertEquals(1, lowStockDish.getDailyStock());
        verify(dishRepository, never()).save(any(Dish.class));
        verify(orderRepository, never()).save(any(FoodOrder.class));
        verify(orderEventPublisher, never()).publishOrderCreated(any(FoodOrder.class));
    }

    @Test
    void placeOrderPropagatesOptimisticLockFailureBeforeSavingOrder() {
        Account customer = Account.builder()
                .id("acc-104")
                .email("race@tiffingrid.io")
                .role(Account.Role.CUSTOMER)
                .build();

        Dish dish = Dish.builder()
                .id("dish-race")
                .title("Masala Dosa")
                .unitPrice(new BigDecimal("11.49"))
                .isAvailable(true)
                .dailyStock(5)
                .version(1L)
                .build();

        when(accountRepository.findByEmail("race@tiffingrid.io")).thenReturn(Optional.of(customer));
        when(dishRepository.findById("dish-race")).thenReturn(Optional.of(dish));
        when(dishRepository.save(any(Dish.class)))
                .thenThrow(new OptimisticLockingFailureException("Version mismatch"));

        PlaceOrderRequest request = new PlaceOrderRequest(
                List.of(new PlaceOrderRequest.OrderLineRequest("dish-race", 2, null)),
                "10 Indiranagar"
        );

        assertThrows(
                OptimisticLockingFailureException.class,
                () -> foodOrderService.placeOrder("race@tiffingrid.io", request)
        );

        verify(orderRepository, never()).save(any(FoodOrder.class));
        verify(orderEventPublisher, never()).publishOrderCreated(any(FoodOrder.class));
    }

    @Test
    void placeOrderRejectsUnavailableDishAndDoesNotSave() {
        Account customer = Account.builder()
                .id("acc-102")
                .email("buyer2@tiffingrid.io")
                .role(Account.Role.CUSTOMER)
                .build();

        Dish soldOutDish = Dish.builder()
                .id("dish-99")
                .title("Weekend Haleem")
                .unitPrice(new BigDecimal("14.00"))
                .isAvailable(false)
                .build();

        when(accountRepository.findByEmail("buyer2@tiffingrid.io")).thenReturn(Optional.of(customer));
        when(dishRepository.findById("dish-99")).thenReturn(Optional.of(soldOutDish));

        PlaceOrderRequest request = new PlaceOrderRequest(
                List.of(new PlaceOrderRequest.OrderLineRequest("dish-99", 1, null)),
                "12 Park Street"
        );

        ResponseStatusException ex = assertThrows(
                ResponseStatusException.class,
                () -> foodOrderService.placeOrder("buyer2@tiffingrid.io", request)
        );

        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatusCode());
        verify(orderRepository, never()).save(any(FoodOrder.class));
        verify(orderEventPublisher, never()).publishOrderCreated(any(FoodOrder.class));
    }

    @Test
    void changeStageSavesAndPublishesStageUpdatedEvent() {
        FoodOrder existing = FoodOrder.builder()
                .id("ord-500")
                .customerEmail("buyer@tiffingrid.io")
                .orderStage(FoodOrder.OrderStage.RECEIVED)
                .build();

        when(orderRepository.findById("ord-500")).thenReturn(Optional.of(existing));
        when(orderRepository.save(any(FoodOrder.class))).thenAnswer(inv -> inv.getArgument(0));

        FoodOrder updated = foodOrderService.changeStage("ord-500", FoodOrder.OrderStage.DISPATCHED);

        assertEquals(FoodOrder.OrderStage.DISPATCHED, updated.getOrderStage());
        verify(orderEventPublisher).publishStageUpdated(updated);
    }
}
