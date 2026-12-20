package com.tiffingrid.dto;

import com.tiffingrid.model.TiffinSubscription;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class UpdateSubscriptionStatusRequest {

    @NotNull(message = "Subscription status is required")
    private TiffinSubscription.SubscriptionStatus status;
}
