package com.tiffingrid.service;

import com.tiffingrid.dto.OrderEvent;
import com.tiffingrid.model.FoodOrder;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;
import java.util.concurrent.CopyOnWriteArrayList;

@Slf4j
@Service
public class OrderEventPublisher {

    public static final String EVENT_CONNECTED = "CONNECTED";
    public static final String EVENT_ORDER_CREATED = "ORDER_CREATED";
    public static final String EVENT_STAGE_UPDATED = "STAGE_UPDATED";

    private static final long EMITTER_TIMEOUT_MS = 30L * 60L * 1000L;

    private final ConcurrentMap<String, CopyOnWriteArrayList<SseEmitter>> customerEmitters =
            new ConcurrentHashMap<>();
    private final CopyOnWriteArrayList<SseEmitter> adminEmitters = new CopyOnWriteArrayList<>();

    public SseEmitter subscribeCustomer(String email) {
        String key = normalizeEmail(email);
        SseEmitter emitter = new SseEmitter(EMITTER_TIMEOUT_MS);

        customerEmitters.computeIfAbsent(key, k -> new CopyOnWriteArrayList<>()).add(emitter);

        Runnable cleanup = () -> removeCustomerEmitter(key, emitter);
        emitter.onCompletion(cleanup);
        emitter.onTimeout(() -> {
            cleanup.run();
            emitter.complete();
        });
        emitter.onError(ex -> cleanup.run());

        sendInitialPing(emitter, cleanup);
        return emitter;
    }

    public SseEmitter subscribeAdmin() {
        SseEmitter emitter = new SseEmitter(EMITTER_TIMEOUT_MS);
        adminEmitters.add(emitter);

        Runnable cleanup = () -> adminEmitters.remove(emitter);
        emitter.onCompletion(cleanup);
        emitter.onTimeout(() -> {
            cleanup.run();
            emitter.complete();
        });
        emitter.onError(ex -> cleanup.run());

        sendInitialPing(emitter, cleanup);
        return emitter;
    }

    public void publishOrderCreated(FoodOrder order) {
        OrderEvent event = OrderEvent.builder()
                .eventType(EVENT_ORDER_CREATED)
                .order(order)
                .timestamp(Instant.now())
                .build();

        broadcastToAdmins(event);
        sendToCustomer(order.getCustomerEmail(), event);
    }

    public void publishStageUpdated(FoodOrder order) {
        OrderEvent event = OrderEvent.builder()
                .eventType(EVENT_STAGE_UPDATED)
                .order(order)
                .timestamp(Instant.now())
                .build();

        sendToCustomer(order.getCustomerEmail(), event);
        broadcastToAdmins(event);
    }

    private void sendToCustomer(String email, OrderEvent event) {
        if (email == null || email.isBlank()) {
            return;
        }
        String key = normalizeEmail(email);
        List<SseEmitter> emitters = customerEmitters.get(key);
        if (emitters == null || emitters.isEmpty()) {
            return;
        }
        for (SseEmitter emitter : emitters) {
            sendEvent(emitter, event.getEventType(), event, () -> removeCustomerEmitter(key, emitter));
        }
    }

    private void broadcastToAdmins(OrderEvent event) {
        for (SseEmitter emitter : adminEmitters) {
            sendEvent(emitter, event.getEventType(), event, () -> adminEmitters.remove(emitter));
        }
    }

    private void sendInitialPing(SseEmitter emitter, Runnable onFailure) {
        sendEvent(emitter, EVENT_CONNECTED, "ok", onFailure);
    }

    private void sendEvent(SseEmitter emitter, String name, Object payload, Runnable onFailure) {
        try {
            emitter.send(SseEmitter.event()
                    .name(name)
                    .data(payload, payload instanceof String ? MediaType.TEXT_PLAIN : MediaType.APPLICATION_JSON));
        } catch (IOException | IllegalStateException ex) {
            log.debug("Closing unreachable SSE emitter for event {}: {}", name, ex.getMessage());
            onFailure.run();
            emitter.complete();
        }
    }

    private void removeCustomerEmitter(String key, SseEmitter emitter) {
        customerEmitters.computeIfPresent(key, (k, list) -> {
            list.remove(emitter);
            return list.isEmpty() ? null : list;
        });
    }

    private String normalizeEmail(String email) {
        return email.trim().toLowerCase();
    }
}
