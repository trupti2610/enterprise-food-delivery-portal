import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { Dish } from '../../core/models/dish.model';
import {
  MealSlot,
  PlanType,
  SubscriptionStatus,
  TiffinSubscription
} from '../../core/models/subscription.model';
import { DishService } from '../../core/services/dish.service';
import { SubscriptionService } from '../../core/services/subscription.service';

@Component({
  selector: 'app-subscriptions',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <section class="page-container">
      <div class="page-header">
        <div>
          <h1>Tiffin Plans</h1>
          <p>Subscribe to automated weekly lunch or dinner deliveries. Pause or skip any day.</p>
        </div>
        <button
          type="button"
          class="btn btn-secondary btn-sm"
          data-testid="refresh-subscriptions-btn"
          (click)="loadSubscriptions()"
        >
          Refresh
        </button>
      </div>

      @if (feedbackMessage) {
        <div class="alert alert-success banner-gap" data-testid="sub-feedback-banner">
          {{ feedbackMessage }}
        </div>
      }

      @if (errorMessage) {
        <div class="alert alert-error banner-gap" data-testid="sub-error-banner">
          {{ errorMessage }}
        </div>
      }

      <div class="plans-layout">
        <div class="card form-card">
          <h2>Start a Weekly Plan</h2>
          <form class="sub-form" (ngSubmit)="createPlan()">
            <div class="row-2">
              <div class="field">
                <label for="sub-plan-type">Schedule</label>
                <select
                  id="sub-plan-type"
                  name="planType"
                  class="select"
                  [(ngModel)]="planType"
                  data-testid="sub-plan-type-select"
                >
                  <option value="WEEKLY_5_DAYS">Mon–Fri (5 Days)</option>
                  <option value="WEEKLY_7_DAYS">Mon–Sun (7 Days)</option>
                </select>
              </div>
              <div class="field">
                <label for="sub-meal-slot">Meal slot</label>
                <select
                  id="sub-meal-slot"
                  name="mealSlot"
                  class="select"
                  [(ngModel)]="mealSlot"
                  data-testid="sub-meal-slot-select"
                >
                  <option value="LUNCH">Lunch</option>
                  <option value="DINNER">Dinner</option>
                </select>
              </div>
            </div>

            <div class="field">
              <label for="sub-start-date">Start date</label>
              <input
                id="sub-start-date"
                name="startDate"
                type="date"
                class="input"
                [(ngModel)]="startDate"
                data-testid="sub-start-date-input"
              />
            </div>

            <div class="field">
              <label for="sub-address">Delivery address</label>
              <textarea
                id="sub-address"
                name="deliveryAddress"
                rows="2"
                class="textarea"
                required
                [(ngModel)]="deliveryAddress"
                placeholder="Building, flat number, street address..."
                data-testid="sub-address-input"
              ></textarea>
            </div>

            <div class="field">
              <label>Preferred dishes (select at least one)</label>
              @if (loadingDishes) {
                <div class="hint">Loading menu dishes...</div>
              } @else if (dishes.length === 0) {
                <div class="hint">No dishes currently available.</div>
              } @else {
                <div class="dish-checks">
                  @for (dish of dishes; track dish.id) {
                    <label class="dish-check">
                      <input
                        type="checkbox"
                        [checked]="selectedDishIds.has(dish.id)"
                        [attr.data-testid]="'sub-dish-check-' + dish.id"
                        (change)="toggleDish(dish.id)"
                      />
                      <span class="dish-check-title">{{ dish.title }}</span>
                      <span class="dish-check-price">\${{ dish.unitPrice | number: '1.2-2' }}</span>
                    </label>
                  }
                </div>
              }
            </div>

            <button
              type="submit"
              class="btn btn-primary submit-btn"
              [disabled]="submitting"
              data-testid="sub-create-btn"
            >
              {{ submitting ? 'Creating plan...' : 'Subscribe to Weekly Plan' }}
            </button>
          </form>
        </div>

        <div class="list-col">
          <h2>My Subscriptions</h2>

          @if (loadingSubs) {
            <div class="card empty-state" data-testid="subs-loading">
              Loading your tiffin plans...
            </div>
          } @else if (subscriptions.length === 0) {
            <div class="card empty-state" data-testid="subs-empty">
              <h3>No active tiffin plans yet</h3>
              <p>Pick your preferred dishes and schedule on the left to automate daily orders.</p>
            </div>
          } @else {
            <div class="subs-list">
              @for (sub of subscriptions; track sub.id) {
                <article class="card sub-card" [attr.data-testid]="'sub-card-' + sub.id">
                  <div class="sub-head">
                    <div>
                      <div class="badge-row">
                        <span class="badge badge-accent">
                          {{ sub.planType === 'WEEKLY_5_DAYS' ? 'Mon–Fri' : 'Mon–Sun' }}
                        </span>
                        <span class="badge badge-info">{{ sub.mealSlot }}</span>
                        <span
                          class="badge"
                          [class.badge-success]="sub.status === 'ACTIVE'"
                          [class.badge-warning]="sub.status === 'PAUSED'"
                          [class.badge-danger]="sub.status === 'CANCELLED'"
                          [attr.data-testid]="'sub-status-badge-' + sub.id"
                        >
                          {{ sub.status }}
                        </span>
                      </div>
                      <p class="meta">
                        Starts {{ sub.startDate }} · {{ sub.deliveryAddress }}
                      </p>
                    </div>
                  </div>

                  <div class="dish-chips">
                    @for (dishId of sub.preferredDishIds; track dishId) {
                      <span class="badge badge-neutral">{{ dishName(dishId) }}</span>
                    }
                  </div>

                  @if (sub.skippedDates.length > 0) {
                    <div class="skipped-row" [attr.data-testid]="'sub-skipped-dates-' + sub.id">
                      <span class="meta-label">Skipped:</span>
                      @for (date of sub.skippedDates; track date) {
                        <span class="badge badge-warning">{{ date }}</span>
                      }
                    </div>
                  }

                  @if (sub.status !== 'CANCELLED') {
                    <div class="sub-actions">
                      <button
                        type="button"
                        class="btn btn-secondary btn-sm"
                        [disabled]="busySubId === sub.id"
                        [attr.data-testid]="'sub-toggle-btn-' + sub.id"
                        (click)="togglePauseResume(sub)"
                      >
                        {{ sub.status === 'ACTIVE' ? 'Pause Plan' : 'Resume Plan' }}
                      </button>

                      <button
                        type="button"
                        class="btn btn-secondary btn-sm"
                        [disabled]="busySubId === sub.id || isTomorrowSkipped(sub)"
                        [attr.data-testid]="'sub-skip-tomorrow-btn-' + sub.id"
                        (click)="skipTomorrow(sub)"
                      >
                        {{ isTomorrowSkipped(sub) ? 'Tomorrow Skipped' : 'Skip Tomorrow' }}
                      </button>

                      <button
                        type="button"
                        class="btn btn-danger btn-sm"
                        [disabled]="busySubId === sub.id"
                        [attr.data-testid]="'sub-cancel-btn-' + sub.id"
                        (click)="cancelPlan(sub)"
                      >
                        Cancel
                      </button>
                    </div>
                  }
                </article>
              }
            </div>
          }
        </div>
      </div>
    </section>
  `,
  styles: [`
    .banner-gap {
      margin-bottom: 1rem;
    }

    .plans-layout {
      display: grid;
      grid-template-columns: 390px minmax(0, 1fr);
      gap: 1.25rem;
      align-items: start;
    }

    .form-card {
      padding: 1.3rem;
      position: sticky;
      top: 84px;
    }

    .form-card h2,
    .list-col h2 {
      margin: 0 0 1rem;
      font-size: 1.18rem;
    }

    .sub-form {
      display: flex;
      flex-direction: column;
      gap: 0.9rem;
    }

    .row-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.7rem;
    }

    .dish-checks {
      display: flex;
      flex-direction: column;
      gap: 0.45rem;
      max-height: 220px;
      overflow-y: auto;
      padding: 0.6rem;
      border: 1px solid var(--border);
      border-radius: var(--radius-sm);
      background: var(--bg);
    }

    .dish-check {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      font-size: 0.88rem;
      cursor: pointer;
    }

    .dish-check-title {
      flex: 1;
      font-weight: 500;
    }

    .dish-check-price {
      color: var(--text-muted);
      font-size: 0.82rem;
    }

    .hint {
      font-size: 0.86rem;
      color: var(--text-muted);
    }

    .submit-btn {
      width: 100%;
    }

    .subs-list {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .sub-card {
      padding: 1.2rem;
      display: flex;
      flex-direction: column;
      gap: 0.8rem;
    }

    .badge-row,
    .dish-chips,
    .skipped-row,
    .sub-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.45rem;
    }

    .meta {
      margin: 0.45rem 0 0;
      font-size: 0.86rem;
      color: var(--text-muted);
    }

    .meta-label {
      font-size: 0.8rem;
      font-weight: 700;
      color: var(--text-muted);
    }

    .sub-actions {
      padding-top: 0.65rem;
      border-top: 1px solid var(--surface-muted);
    }

    @media (max-width: 900px) {
      .plans-layout {
        grid-template-columns: 1fr;
      }

      .form-card {
        position: static;
      }
    }
  `]
})
export class SubscriptionsComponent implements OnInit {
  private readonly subscriptionService = inject(SubscriptionService);
  private readonly dishService = inject(DishService);
  private readonly cdr = inject(ChangeDetectorRef);

  dishes: Dish[] = [];
  subscriptions: TiffinSubscription[] = [];
  selectedDishIds = new Set<string>();

  planType: PlanType = 'WEEKLY_5_DAYS';
  mealSlot: MealSlot = 'LUNCH';
  deliveryAddress = '';
  startDate = this.formatLocalDate(new Date());

  loadingDishes = true;
  loadingSubs = true;
  submitting = false;
  busySubId: string | null = null;
  feedbackMessage = '';
  errorMessage = '';

  readonly tomorrowIso = this.computeTomorrowIso();

  ngOnInit(): void {
    this.loadDishes();
    this.loadSubscriptions();
  }

  loadDishes(): void {
    this.loadingDishes = true;
    this.dishService
      .getAvailableDishes()
      .pipe(
        finalize(() => {
          this.loadingDishes = false;
          this.cdr.detectChanges();
        })
      )
      .subscribe({
        next: (list) => {
          this.dishes = Array.isArray(list) ? list : [];
          this.loadingDishes = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.loadingDishes = false;
          this.cdr.detectChanges();
        }
      });
  }

  loadSubscriptions(): void {
    this.loadingSubs = true;
    this.errorMessage = '';
    this.subscriptionService
      .getMySubscriptions()
      .pipe(
        finalize(() => {
          this.loadingSubs = false;
          this.cdr.detectChanges();
        })
      )
      .subscribe({
        next: (list) => {
          this.subscriptions = Array.isArray(list) ? list : [];
          this.loadingSubs = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.errorMessage = err?.error?.message || 'Unable to load tiffin plans.';
          this.loadingSubs = false;
          this.cdr.detectChanges();
        }
      });
  }

  toggleDish(dishId: string): void {
    if (this.selectedDishIds.has(dishId)) {
      this.selectedDishIds.delete(dishId);
    } else {
      this.selectedDishIds.add(dishId);
    }
  }

  createPlan(): void {
    this.clearNotices();
    if (this.selectedDishIds.size === 0) {
      this.errorMessage = 'Please select at least one preferred dish.';
      return;
    }
    if (!this.deliveryAddress.trim()) {
      this.errorMessage = 'Please enter a delivery address.';
      return;
    }

    this.submitting = true;
    this.subscriptionService
      .createSubscription({
        planType: this.planType,
        mealSlot: this.mealSlot,
        preferredDishIds: Array.from(this.selectedDishIds),
        deliveryAddress: this.deliveryAddress.trim(),
        startDate: this.startDate || undefined
      })
      .pipe(
        finalize(() => {
          this.submitting = false;
          this.cdr.detectChanges();
        })
      )
      .subscribe({
        next: (created) => {
          this.subscriptions = [created, ...this.subscriptions];
          this.selectedDishIds.clear();
          this.deliveryAddress = '';
          this.feedbackMessage = 'Subscribed to your weekly tiffin plan!';
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.errorMessage = err?.error?.message || 'Unable to create subscription.';
          this.cdr.detectChanges();
        }
      });
  }

  togglePauseResume(sub: TiffinSubscription): void {
    const next: SubscriptionStatus = sub.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    this.updateStatus(sub, next, `Plan ${next === 'PAUSED' ? 'paused' : 'resumed'}.`);
  }

  cancelPlan(sub: TiffinSubscription): void {
    this.updateStatus(sub, 'CANCELLED', 'Plan cancelled.');
  }

  skipTomorrow(sub: TiffinSubscription): void {
    this.busySubId = sub.id;
    this.clearNotices();
    this.subscriptionService
      .skipDate(sub.id, this.tomorrowIso)
      .pipe(
        finalize(() => {
          this.busySubId = null;
          this.cdr.detectChanges();
        })
      )
      .subscribe({
        next: (updated) => {
          this.replaceSub(updated);
          this.feedbackMessage = `Skipped delivery for ${this.tomorrowIso}.`;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.errorMessage = err?.error?.message || 'Unable to skip tomorrow.';
          this.cdr.detectChanges();
        }
      });
  }

  isTomorrowSkipped(sub: TiffinSubscription): boolean {
    return (sub.skippedDates ?? []).includes(this.tomorrowIso);
  }

  dishName(dishId: string): string {
    return this.dishes.find((d) => d.id === dishId)?.title ?? `Dish ${dishId.slice(-5)}`;
  }

  private updateStatus(
    sub: TiffinSubscription,
    status: SubscriptionStatus,
    successText: string
  ): void {
    this.busySubId = sub.id;
    this.clearNotices();
    this.subscriptionService
      .updateStatus(sub.id, status)
      .pipe(
        finalize(() => {
          this.busySubId = null;
          this.cdr.detectChanges();
        })
      )
      .subscribe({
        next: (updated) => {
          this.replaceSub(updated);
          this.feedbackMessage = successText;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.errorMessage = err?.error?.message || 'Unable to update subscription status.';
          this.cdr.detectChanges();
        }
      });
  }

  private replaceSub(updated: TiffinSubscription): void {
    this.subscriptions = this.subscriptions.map((s) => (s.id === updated.id ? updated : s));
  }

  private clearNotices(): void {
    this.feedbackMessage = '';
    this.errorMessage = '';
  }

  private computeTomorrowIso(): string {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return this.formatLocalDate(tomorrow);
  }

  private formatLocalDate(d: Date): string {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
