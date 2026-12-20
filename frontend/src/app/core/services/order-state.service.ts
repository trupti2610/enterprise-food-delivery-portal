import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { BehaviorSubject, Observable, map, tap } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';
import { Dish } from '../models/dish.model';
import {
  CartItem,
  FoodOrder,
  OrderStage,
  PaymentEventType,
  PaymentIntentResponse,
  PlaceOrderRequest,
  UpdateOrderStageRequest
} from '../models/food-order.model';

const CART_KEY = 'tg_cart';

@Injectable({
  providedIn: 'root'
})
export class OrderStateService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${API_BASE_URL}/orders`;

  private readonly cartSubject = new BehaviorSubject<CartItem[]>(this.loadCart());
  readonly cart$ = this.cartSubject.asObservable();

  readonly cartCount$ = this.cart$.pipe(
    map((items) => items.reduce((sum, item) => sum + item.qty, 0))
  );

  readonly cartTotal$ = this.cart$.pipe(
    map((items) =>
      items.reduce((sum, item) => sum + Number(item.dish.unitPrice) * item.qty, 0)
    )
  );

  getCartSnapshot(): CartItem[] {
    return this.cartSubject.value;
  }

  addItem(dish: Dish, qty = 1, spiceNote?: string): void {
    const safeQty = Math.max(1, Math.floor(qty));
    const current = [...this.cartSubject.value];
    const index = current.findIndex((entry) => entry.dish.id === dish.id);

    if (index >= 0) {
      const existing = current[index];
      current[index] = {
        ...existing,
        dish,
        qty: existing.qty + safeQty,
        spiceNote: spiceNote !== undefined ? spiceNote : existing.spiceNote
      };
    } else {
      current.push({ dish, qty: safeQty, spiceNote });
    }

    this.commitCart(current);
  }

  updateQty(dishId: string, qty: number): void {
    if (qty <= 0) {
      this.removeItem(dishId);
      return;
    }
    const updated = this.cartSubject.value.map((entry) =>
      entry.dish.id === dishId ? { ...entry, qty: Math.floor(qty) } : entry
    );
    this.commitCart(updated);
  }

  updateSpiceNote(dishId: string, spiceNote: string): void {
    const updated = this.cartSubject.value.map((entry) =>
      entry.dish.id === dishId ? { ...entry, spiceNote } : entry
    );
    this.commitCart(updated);
  }

  removeItem(dishId: string): void {
    const filtered = this.cartSubject.value.filter((entry) => entry.dish.id !== dishId);
    this.commitCart(filtered);
  }

  clearCart(): void {
    this.commitCart([]);
  }

  placeOrder(dropAddress: string): Observable<FoodOrder> {
    const payload: PlaceOrderRequest = {
      dropAddress: dropAddress.trim(),
      items: this.cartSubject.value.map((entry) => ({
        dishId: entry.dish.id,
        qty: entry.qty,
        spiceNote: entry.spiceNote?.trim() || undefined
      }))
    };

    return this.http
      .post<FoodOrder>(this.baseUrl, payload)
      .pipe(tap(() => this.clearCart()));
  }

  getMyOrders(): Observable<FoodOrder[]> {
    return this.http.get<FoodOrder[]>(`${this.baseUrl}/mine`);
  }

  getAllOrders(): Observable<FoodOrder[]> {
    return this.http.get<FoodOrder[]>(`${this.baseUrl}/all`);
  }

  updateOrderStage(orderId: string, orderStage: OrderStage): Observable<FoodOrder> {
    const payload: UpdateOrderStageRequest = { orderStage };
    return this.http.patch<FoodOrder>(`${this.baseUrl}/${orderId}/stage`, payload);
  }

  createPaymentIntent(orderId: string): Observable<PaymentIntentResponse> {
    return this.http.post<PaymentIntentResponse>(`${API_BASE_URL}/payments/create-intent`, {
      orderId
    });
  }

  simulatePayment(orderId: string, eventType: PaymentEventType): Observable<FoodOrder> {
    return this.http.post<FoodOrder>(`${API_BASE_URL}/payments/simulate`, {
      orderId,
      eventType
    });
  }

  openCustomerOrderStream(token: string): EventSource {
    return new EventSource(`${this.baseUrl}/stream?token=${encodeURIComponent(token)}`);
  }

  openAdminOrderStream(token: string): EventSource {
    return new EventSource(
      `${API_BASE_URL}/admin/orders/stream?token=${encodeURIComponent(token)}`
    );
  }

  private commitCart(items: CartItem[]): void {
    localStorage.setItem(CART_KEY, JSON.stringify(items));
    this.cartSubject.next(items);
  }

  private loadCart(): CartItem[] {
    const raw = localStorage.getItem(CART_KEY);
    if (!raw) {
      return [];
    }
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as CartItem[]) : [];
    } catch {
      return [];
    }
  }
}
