export type AccountRole = 'CUSTOMER' | 'KITCHEN_ADMIN';

export interface Account {
  id: string;
  email: string;
  fullName: string;
  role: AccountRole;
  createdAt?: string;
}

export interface SignupRequest {
  email: string;
  password: string;
  fullName: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface AuthResponse {
  token: string;
  tokenType: string;
  expiresInMs: number;
  id: string;
  email: string;
  fullName: string;
  role: AccountRole;
}
