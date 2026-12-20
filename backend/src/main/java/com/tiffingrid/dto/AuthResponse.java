package com.tiffingrid.dto;

import com.tiffingrid.model.Account;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AuthResponse {

    private String token;

    @Builder.Default
    private String tokenType = "Bearer";

    private long expiresInMs;
    private String id;
    private String email;
    private String fullName;
    private Account.Role role;
}
