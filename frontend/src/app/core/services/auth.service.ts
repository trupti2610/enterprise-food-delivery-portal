import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { BehaviorSubject, Observable, tap } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';
import {
  Account,
  AccountRole,
  AuthResponse,
  LoginRequest,
  SignupRequest
} from '../models/account.model';

const TOKEN_KEY = 'tg_token';
const ROLE_KEY = 'tg_role';
const ACCOUNT_KEY = 'tg_account';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${API_BASE_URL}/auth`;

  private readonly accountSubject = new BehaviorSubject<Account | null>(this.loadStoredAccount());
  readonly currentAccount$ = this.accountSubject.asObservable();

  signup(payload: SignupRequest): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${this.baseUrl}/signup`, payload)
      .pipe(tap((res) => this.persistSession(res)));
  }

  login(payload: LoginRequest): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${this.baseUrl}/login`, payload)
      .pipe(tap((res) => this.persistSession(res)));
  }

  logout(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(ROLE_KEY);
    localStorage.removeItem(ACCOUNT_KEY);
    this.accountSubject.next(null);
  }

  get token(): string | null {
    const raw = localStorage.getItem(TOKEN_KEY);
    if (!raw) {
      return null;
    }
    if (this.isTokenExpired(raw)) {
      this.logout();
      return null;
    }
    return raw;
  }

  get role(): AccountRole | null {
    const current = this.token;
    if (!current) {
      return null;
    }
    const stored = localStorage.getItem(ROLE_KEY);
    return stored === 'CUSTOMER' || stored === 'KITCHEN_ADMIN' ? stored : null;
  }

  get currentAccount(): Account | null {
    return this.accountSubject.value;
  }

  isLoggedIn(): boolean {
    return this.token !== null;
  }

  isAdmin(): boolean {
    return this.isLoggedIn() && this.role === 'KITCHEN_ADMIN';
  }

  private persistSession(res: AuthResponse): void {
    const account: Account = {
      id: res.id,
      email: res.email,
      fullName: res.fullName,
      role: res.role
    };
    localStorage.setItem(TOKEN_KEY, res.token);
    localStorage.setItem(ROLE_KEY, res.role);
    localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account));
    this.accountSubject.next(account);
  }

  private loadStoredAccount(): Account | null {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token || this.isTokenExpired(token)) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(ROLE_KEY);
      localStorage.removeItem(ACCOUNT_KEY);
      return null;
    }
    const raw = localStorage.getItem(ACCOUNT_KEY);
    if (!raw) {
      return null;
    }
    try {
      return JSON.parse(raw) as Account;
    } catch {
      return null;
    }
  }

  private isTokenExpired(token: string): boolean {
    const parts = token.split('.');
    if (parts.length !== 3) {
      return true;
    }
    try {
      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
      const claims = JSON.parse(atob(padded)) as Record<string, unknown>;
      const exp = claims['exp'];
      if (typeof exp !== 'number') {
        return false;
      }
      return Date.now() >= exp * 1000;
    } catch {
      return true;
    }
  }
}
