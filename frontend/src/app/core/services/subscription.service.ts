import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';
import {
  CreateSubscriptionRequest,
  DailyBatchResult,
  SubscriptionStatus,
  TiffinSubscription
} from '../models/subscription.model';

@Injectable({
  providedIn: 'root'
})
export class SubscriptionService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${API_BASE_URL}/subscriptions`;

  createSubscription(payload: CreateSubscriptionRequest): Observable<TiffinSubscription> {
    return this.http.post<TiffinSubscription>(this.baseUrl, payload);
  }

  getMySubscriptions(): Observable<TiffinSubscription[]> {
    return this.http.get<TiffinSubscription[]>(`${this.baseUrl}/mine`);
  }

  skipDate(subscriptionId: string, date: string): Observable<TiffinSubscription> {
    return this.http.patch<TiffinSubscription>(`${this.baseUrl}/${subscriptionId}/skip-date`, {
      date
    });
  }

  updateStatus(
    subscriptionId: string,
    status: SubscriptionStatus
  ): Observable<TiffinSubscription> {
    return this.http.patch<TiffinSubscription>(`${this.baseUrl}/${subscriptionId}/status`, {
      status
    });
  }

  runDailyKitchenBatch(): Observable<DailyBatchResult> {
    return this.http.post<DailyBatchResult>(`${API_BASE_URL}/admin/kitchen/run-daily-batch`, {});
  }
}
