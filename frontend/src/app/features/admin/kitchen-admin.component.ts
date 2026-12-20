import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, NgZone, OnDestroy, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { AnalyticsResponse } from '../../core/models/analytics.model';
import { Dish, DishRequest } from '../../core/models/dish.model';
import { FoodOrder, OrderEvent, OrderStage } from '../../core/models/food-order.model';
import { AnalyticsService } from '../../core/services/analytics.service';
import { AuthService } from '../../core/services/auth.service';
import { DishService } from '../../core/services/dish.service';
import { OrderStateService } from '../../core/services/order-state.service';
import { SubscriptionService } from '../../core/services/subscription.service';

const ALL_STAGES: OrderStage[] = [
  'PENDING_PAYMENT',
  'RECEIVED',
  'IN_KITCHEN',
  'DISPATCHED',
  'COMPLETED',
  'CANCELLED',
  'PAYMENT_FAILED'
];

@Component({
  selector: 'app-kitchen-admin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <section class="page-container">
      <div class="page-header">
        <div>
          <h1>Kitchen Admin</h1>
          <p>Manage live order dispatch stages and dish inventory.</p>
        </div>
        <div class="tab-bar" role="tablist">
          <span
            class="badge"
            [class.badge-success]="liveConnected"
            [class.badge-neutral]="!liveConnected"
            data-testid="admin-live-badge"
          >
            {{ liveConnected ? '● Live Queue' : 'Offline' }}
          </span>
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            [disabled]="runningBatch"
            data-testid="run-daily-batch-btn"
            (click)="runMorningBatch()"
          >
            {{ runningBatch ? 'Running Batch...' : 'Run Morning Kitchen Batch' }}
          </button>
          <button
            type="button"
            class="btn btn-sm"
            [class.btn-primary]="activeTab === 'orders'"
            [class.btn-secondary]="activeTab !== 'orders'"
            data-testid="admin-tab-orders"
            (click)="activeTab = 'orders'"
          >
            Order Dispatch ({{ orders.length }})
          </button>
          <button
            type="button"
            class="btn btn-sm"
            [class.btn-primary]="activeTab === 'dishes'"
            [class.btn-secondary]="activeTab !== 'dishes'"
            data-testid="admin-tab-dishes"
            (click)="activeTab = 'dishes'"
          >
            Dish Inventory ({{ dishes.length }})
          </button>
        </div>
      </div>

      @if (feedbackMessage) {
        <div class="alert alert-success banner-gap" data-testid="admin-feedback-banner">
          {{ feedbackMessage }}
        </div>
      }

      @if (errorMessage) {
        <div class="alert alert-error banner-gap" data-testid="admin-error-banner">
          {{ errorMessage }}
        </div>
      }

      <div class="kpi-grid" data-testid="admin-kpi-grid">
        <article class="card kpi-card" data-testid="kpi-total-revenue">
          <span class="kpi-label">Total Revenue</span>
          <strong class="kpi-value">
            \${{ (analytics?.totalRevenue ?? 0) | number: '1.2-2' }}
          </strong>
          <span class="kpi-sub">Excludes cancelled orders</span>
        </article>

        <article class="card kpi-card" data-testid="kpi-total-orders">
          <span class="kpi-label">Total Orders</span>
          <strong class="kpi-value">{{ analytics?.totalOrders ?? 0 }}</strong>
          <span class="kpi-sub">All-time orders placed</span>
        </article>

        <article class="card kpi-card" data-testid="kpi-active-orders">
          <span class="kpi-label">Active Kitchen Orders</span>
          <strong class="kpi-value kpi-accent">{{ analytics?.activeKitchenOrders ?? 0 }}</strong>
          <span class="kpi-sub">Received, in kitchen &amp; dispatched</span>
        </article>

        <article class="card kpi-card" data-testid="kpi-top-dish">
          <span class="kpi-label">Top-Selling Dish</span>
          @if (analytics && analytics.topSellingDishes.length > 0) {
            <strong class="kpi-value kpi-dish">
              {{ analytics.topSellingDishes[0].dishTitle }}
            </strong>
            <span class="kpi-sub">
              {{ analytics.topSellingDishes[0].totalQty }} sold · \${{ analytics.topSellingDishes[0].revenue | number: '1.2-2' }}
            </span>
          } @else {
            <strong class="kpi-value kpi-dish">—</strong>
            <span class="kpi-sub">No sales recorded yet</span>
          }
        </article>
      </div>

      @if (analytics && analytics.topSellingDishes.length > 1) {
        <div class="card top-dishes-strip" data-testid="admin-top-dishes-list">
          <span class="strip-title">Top Dishes:</span>
          @for (item of analytics.topSellingDishes; track item.dishId) {
            <span class="badge badge-neutral">
              {{ item.dishTitle }} ({{ item.totalQty }})
            </span>
          }
        </div>
      }

      @if (activeTab === 'orders') {
        <div class="section-bar">
          <h2>Live Order Queue</h2>
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            data-testid="admin-refresh-orders-btn"
            (click)="loadOrders()"
          >
            Refresh Orders
          </button>
        </div>

        @if (loadingOrders) {
          <div class="card empty-state" data-testid="admin-orders-loading">Loading orders...</div>
        } @else if (orders.length === 0) {
          <div class="card empty-state" data-testid="admin-orders-empty">
            <h3>No orders in the queue</h3>
            <p>Incoming customer orders will appear here.</p>
          </div>
        } @else {
          <div class="orders-grid">
            @for (order of orders; track order.id) {
              <article class="card dispatch-card" [attr.data-testid]="'admin-order-card-' + order.id">
                <div class="dispatch-top">
                  <div>
                    <div class="order-id">#{{ order.id.slice(-6).toUpperCase() }}</div>
                    <div class="meta">{{ order.customerEmail }} · {{ order.placedAt | date: 'short' }}</div>
                    <div class="meta">{{ order.dropAddress }}</div>
                  </div>
                  <div class="top-right">
                    <span
                      class="badge"
                      [ngClass]="stageBadgeClass(order.orderStage)"
                      [attr.data-testid]="'admin-order-stage-badge-' + order.id"
                    >
                      {{ formatStage(order.orderStage) }}
                    </span>
                    <strong>\${{ order.grandTotal | number: '1.2-2' }}</strong>
                  </div>
                </div>

                <div class="order-lines">
                  @for (line of order.items; track line.dishId) {
                    <div class="order-line">
                      <span>{{ line.qty }}× {{ line.dishTitle }}</span>
                      @if (line.spiceNote) {
                        <span class="spice-chip">{{ line.spiceNote }}</span>
                      }
                    </div>
                  }
                </div>

                <div class="dispatch-controls">
                  <select
                    class="select stage-select"
                    [(ngModel)]="selectedStages[order.id]"
                    [attr.data-testid]="'order-stage-select-' + order.id"
                  >
                    @for (stage of allStages; track stage) {
                      <option [value]="stage">{{ formatStage(stage) }}</option>
                    }
                  </select>
                  <button
                    type="button"
                    class="btn btn-primary btn-sm"
                    [disabled]="updatingOrderId === order.id"
                    [attr.data-testid]="'update-stage-btn-' + order.id"
                    (click)="updateOrderStage(order)"
                  >
                    {{ updatingOrderId === order.id ? 'Saving...' : 'Update Stage' }}
                  </button>
                </div>
              </article>
            }
          </div>
        }
      } @else {
        <div class="inventory-layout">
          <div class="card form-card">
            <h2>{{ editingDishId ? 'Edit Dish' : 'Add New Dish' }}</h2>
            <form class="dish-form" (ngSubmit)="saveDish()">
              <div class="field">
                <label for="dish-title">Title</label>
                <input
                  id="dish-title"
                  name="title"
                  type="text"
                  class="input"
                  required
                  [(ngModel)]="dishForm.title"
                  placeholder="Chole Bhature Combo"
                  data-testid="dish-form-title"
                />
              </div>

              <div class="field">
                <label for="dish-summary">Summary</label>
                <textarea
                  id="dish-summary"
                  name="summary"
                  rows="2"
                  class="textarea"
                  required
                  [(ngModel)]="dishForm.summary"
                  placeholder="Short description shown on the menu"
                  data-testid="dish-form-summary"
                ></textarea>
              </div>

              <div class="row-2">
                <div class="field">
                  <label for="dish-price">Unit price ($)</label>
                  <input
                    id="dish-price"
                    name="unitPrice"
                    type="number"
                    min="0.01"
                    step="0.01"
                    class="input"
                    required
                    [(ngModel)]="dishForm.unitPrice"
                    data-testid="dish-form-price"
                  />
                </div>
                <div class="field">
                  <label for="dish-prep">Prep minutes</label>
                  <input
                    id="dish-prep"
                    name="prepMinutes"
                    type="number"
                    min="1"
                    class="input"
                    required
                    [(ngModel)]="dishForm.prepMinutes"
                    data-testid="dish-form-prep"
                  />
                </div>
              </div>

              <div class="row-2">
                <div class="field">
                  <label for="dish-category">Cuisine category</label>
                  <input
                    id="dish-category"
                    name="cuisineCategory"
                    type="text"
                    class="input"
                    required
                    [(ngModel)]="dishForm.cuisineCategory"
                    placeholder="North Indian"
                    data-testid="dish-form-category"
                  />
                </div>
                <div class="field">
                  <label for="dish-stock">Daily stock</label>
                  <input
                    id="dish-stock"
                    name="dailyStock"
                    type="number"
                    min="0"
                    class="input"
                    required
                    [(ngModel)]="dishForm.dailyStock"
                    data-testid="dish-form-stock"
                  />
                </div>
              </div>

              <div class="field">
                <label for="dish-tags">Dietary tags (comma-separated)</label>
                <input
                  id="dish-tags"
                  name="tags"
                  type="text"
                  class="input"
                  [(ngModel)]="tagsInput"
                  placeholder="vegetarian, gluten-free, mild"
                  data-testid="dish-form-tags"
                />
              </div>

              <label class="checkbox-row">
                <input
                  type="checkbox"
                  name="isAvailable"
                  [(ngModel)]="dishForm.isAvailable"
                  data-testid="dish-form-available"
                />
                <span>Available on public menu</span>
              </label>

              <div class="form-actions">
                <button
                  type="submit"
                  class="btn btn-primary"
                  [disabled]="savingDish"
                  data-testid="dish-form-submit"
                >
                  {{ savingDish ? 'Saving...' : (editingDishId ? 'Save Changes' : 'Create Dish') }}
                </button>
                @if (editingDishId) {
                  <button
                    type="button"
                    class="btn btn-secondary"
                    data-testid="dish-form-cancel"
                    (click)="resetForm()"
                  >
                    Cancel
                  </button>
                }
              </div>
            </form>
          </div>

          <div class="dish-list-col">
            <div class="section-bar">
              <h2>Menu Inventory</h2>
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                data-testid="admin-refresh-dishes-btn"
                (click)="loadDishes()"
              >
                Refresh Dishes
              </button>
            </div>

            @if (loadingDishes) {
              <div class="card empty-state" data-testid="admin-dishes-loading">Loading dishes...</div>
            } @else if (dishes.length === 0) {
              <div class="card empty-state" data-testid="admin-dishes-empty">No dishes found.</div>
            } @else {
              <div class="inventory-list">
                @for (dish of dishes; track dish.id) {
                  <article class="card inv-card" [attr.data-testid]="'admin-dish-card-' + dish.id">
                    <div class="inv-head">
                      <div>
                        <span class="badge badge-accent">{{ dish.cuisineCategory }}</span>
                        <span
                          class="badge"
                          [class.badge-success]="dish.isAvailable"
                          [class.badge-danger]="!dish.isAvailable"
                          [attr.data-testid]="'dish-availability-badge-' + dish.id"
                        >
                          {{ dish.isAvailable ? 'Available' : 'Hidden' }}
                        </span>
                        <span
                          class="badge"
                          [class.badge-info]="(dish.dailyStock ?? 0) > 5"
                          [class.badge-warning]="(dish.dailyStock ?? 0) > 0 && (dish.dailyStock ?? 0) <= 5"
                          [class.badge-danger]="(dish.dailyStock ?? 0) === 0"
                          [attr.data-testid]="'dish-stock-badge-' + dish.id"
                        >
                          Stock: {{ dish.dailyStock ?? 0 }}
                        </span>
                        <h3>{{ dish.title }}</h3>
                        <p class="meta">
                          \${{ dish.unitPrice | number: '1.2-2' }} · {{ dish.prepMinutes }} min
                        </p>
                      </div>
                      <div class="inv-actions">
                        <button
                          type="button"
                          class="btn btn-secondary btn-sm"
                          [attr.data-testid]="'edit-dish-btn-' + dish.id"
                          (click)="startEdit(dish)"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          class="btn btn-danger btn-sm"
                          [attr.data-testid]="'delete-dish-btn-' + dish.id"
                          (click)="deleteDish(dish)"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </article>
                }
              </div>
            }
          </div>
        </div>
      }
    </section>
  `,
  styles: [`
    .banner-gap {
      margin-bottom: 1rem;
    }

    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 0.9rem;
      margin-bottom: 1rem;
    }

    .kpi-card {
      padding: 1.05rem 1.15rem;
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }

    .kpi-label {
      font-size: 0.78rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--text-muted);
    }

    .kpi-value {
      font-size: 1.55rem;
      font-weight: 800;
      letter-spacing: -0.02em;
      color: var(--text);
    }

    .kpi-accent {
      color: var(--accent);
    }

    .kpi-dish {
      font-size: 1.08rem;
      line-height: 1.3;
    }

    .kpi-sub {
      font-size: 0.8rem;
      color: var(--text-muted);
    }

    .top-dishes-strip {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.45rem;
      padding: 0.75rem 1rem;
      margin-bottom: 1.25rem;
    }

    .strip-title {
      font-size: 0.82rem;
      font-weight: 700;
      color: var(--text-muted);
      margin-right: 0.25rem;
    }

    .tab-bar {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
    }

    .section-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 0.9rem;
    }

    .section-bar h2 {
      margin: 0;
      font-size: 1.2rem;
    }

    .orders-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(360px, 1fr));
      gap: 1rem;
    }

    .dispatch-card {
      padding: 1.2rem;
      display: flex;
      flex-direction: column;
      gap: 0.85rem;
    }

    .dispatch-top {
      display: flex;
      justify-content: space-between;
      gap: 0.75rem;
      align-items: flex-start;
    }

    .order-id {
      font-weight: 800;
      font-size: 1.02rem;
    }

    .meta {
      margin: 0.15rem 0 0;
      font-size: 0.84rem;
      color: var(--text-muted);
    }

    .top-right {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 0.35rem;
    }

    .order-lines {
      display: flex;
      flex-direction: column;
      gap: 0.3rem;
      padding: 0.65rem 0.75rem;
      background: var(--surface-muted);
      border-radius: var(--radius-sm);
      font-size: 0.88rem;
    }

    .order-line {
      display: flex;
      justify-content: space-between;
      gap: 0.5rem;
      flex-wrap: wrap;
    }

    .spice-chip {
      font-size: 0.78rem;
      color: var(--warning);
      font-weight: 600;
    }

    .dispatch-controls {
      display: flex;
      gap: 0.5rem;
      align-items: center;
    }

    .stage-select {
      flex: 1;
      padding: 0.45rem 0.65rem;
      font-size: 0.86rem;
    }

    .inventory-layout {
      display: grid;
      grid-template-columns: 360px minmax(0, 1fr);
      gap: 1.25rem;
      align-items: start;
    }

    .form-card {
      padding: 1.25rem;
      position: sticky;
      top: 84px;
    }

    .form-card h2 {
      margin: 0 0 1rem;
      font-size: 1.15rem;
    }

    .dish-form {
      display: flex;
      flex-direction: column;
      gap: 0.85rem;
    }

    .row-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.7rem;
    }

    .checkbox-row {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      font-size: 0.9rem;
      font-weight: 600;
      cursor: pointer;
    }

    .form-actions {
      display: flex;
      gap: 0.55rem;
    }

    .inventory-list {
      display: flex;
      flex-direction: column;
      gap: 0.8rem;
    }

    .inv-card {
      padding: 1.05rem 1.2rem;
    }

    .inv-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 1rem;
      flex-wrap: wrap;
    }

    .inv-head h3 {
      margin: 0.4rem 0 0.15rem;
      font-size: 1.04rem;
    }

    .inv-head .badge + .badge {
      margin-left: 0.35rem;
    }

    .inv-actions {
      display: flex;
      gap: 0.45rem;
    }

    @media (max-width: 900px) {
      .kpi-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }

      .inventory-layout {
        grid-template-columns: 1fr;
      }

      .form-card {
        position: static;
      }

      .orders-grid {
        grid-template-columns: 1fr;
      }
    }

    @media (max-width: 520px) {
      .kpi-grid {
        grid-template-columns: 1fr;
      }
    }
  `]
})
export class KitchenAdminComponent implements OnInit, OnDestroy {
  private readonly dishService = inject(DishService);
  private readonly orderState = inject(OrderStateService);
  private readonly analyticsService = inject(AnalyticsService);
  private readonly subscriptionService = inject(SubscriptionService);
  private readonly authService = inject(AuthService);
  private readonly ngZone = inject(NgZone);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly allStages = ALL_STAGES;
  activeTab: 'orders' | 'dishes' = 'orders';

  analytics: AnalyticsResponse | null = null;
  liveConnected = false;
  runningBatch = false;

  orders: FoodOrder[] = [];
  selectedStages: Record<string, OrderStage> = {};
  loadingOrders = true;
  updatingOrderId: string | null = null;

  dishes: Dish[] = [];
  loadingDishes = true;
  savingDish = false;
  editingDishId: string | null = null;
  tagsInput = '';
  dishForm: DishRequest = this.blankDishForm();

  feedbackMessage = '';
  errorMessage = '';

  private eventSource: EventSource | null = null;

  ngOnInit(): void {
    this.loadAnalytics();
    this.loadOrders();
    this.loadDishes();
    this.connectAdminStream();
  }

  ngOnDestroy(): void {
    this.closeAdminStream();
  }

  private connectAdminStream(): void {
    const token = this.authService.token;
    if (!token) {
      return;
    }
    this.closeAdminStream();
    const source = this.orderState.openAdminOrderStream(token);
    this.eventSource = source;

    source.addEventListener('CONNECTED', () => {
      this.ngZone.run(() => {
        this.liveConnected = true;
        this.cdr.detectChanges();
      });
    });

    source.addEventListener('ORDER_CREATED', (evt: MessageEvent) => {
      this.handleOrderEvent(evt, true);
    });

    source.addEventListener('STAGE_UPDATED', (evt: MessageEvent) => {
      this.handleOrderEvent(evt, false);
    });

    source.onerror = () => {
      this.ngZone.run(() => {
        this.liveConnected = false;
        this.cdr.detectChanges();
      });
    };
  }

  private handleOrderEvent(evt: MessageEvent, isNewOrder: boolean): void {
    try {
      const payload = JSON.parse(evt.data) as OrderEvent;
      if (!payload?.order?.id) {
        return;
      }
      this.ngZone.run(() => {
        const order = payload.order;
        const exists = this.orders.some((o) => o.id === order.id);
        if (exists) {
          this.orders = this.orders.map((o) => (o.id === order.id ? order : o));
        } else {
          this.orders = [order, ...this.orders];
        }
        this.selectedStages[order.id] = order.orderStage;
        if (isNewOrder && !exists) {
          this.feedbackMessage = `New order #${order.id.slice(-6).toUpperCase()} arrived from ${order.customerEmail}!`;
          this.loadDishes();
        }
        this.loadingOrders = false;
        this.loadAnalytics();
        this.cdr.detectChanges();
      });
    } catch {
      // Ignore malformed SSE payloads
    }
  }

  private closeAdminStream(): void {
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
    this.liveConnected = false;
  }

  loadAnalytics(): void {
    this.analyticsService.getKitchenAnalytics().subscribe({
      next: (data) => {
        this.analytics = data;
        this.cdr.detectChanges();
      },
      error: () => {
        this.analytics = null;
        this.cdr.detectChanges();
      }
    });
  }

  runMorningBatch(): void {
    this.runningBatch = true;
    this.clearNotices();

    this.subscriptionService
      .runDailyKitchenBatch()
      .pipe(
        finalize(() => {
          this.runningBatch = false;
          this.cdr.detectChanges();
        })
      )
      .subscribe({
        next: (result) => {
          this.feedbackMessage =
            `Morning batch done (${result.runDate}): reset ${result.dishesStockReset} dishes to 25 stock, ` +
            `generated ${result.ordersGenerated} order(s), skipped ${result.skippedCount}.`;
          this.loadOrders();
          this.loadDishes();
          this.loadAnalytics();
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.errorMessage = err?.error?.message || 'Failed to run morning kitchen batch.';
          this.cdr.detectChanges();
        }
      });
  }

  loadOrders(): void {
    this.loadingOrders = true;
    this.orderState
      .getAllOrders()
      .pipe(
        finalize(() => {
          this.loadingOrders = false;
          this.cdr.detectChanges();
        })
      )
      .subscribe({
        next: (list) => {
          this.orders = Array.isArray(list) ? list : [];
          for (const order of this.orders) {
            this.selectedStages[order.id] = order.orderStage;
          }
          this.loadingOrders = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.errorMessage = err?.error?.message || 'Unable to load orders.';
          this.loadingOrders = false;
          this.cdr.detectChanges();
        }
      });
  }

  updateOrderStage(order: FoodOrder): void {
    const nextStage = this.selectedStages[order.id];
    if (!nextStage) {
      return;
    }
    this.updatingOrderId = order.id;
    this.clearNotices();

    this.orderState.updateOrderStage(order.id, nextStage).subscribe({
      next: (updated) => {
        this.orders = this.orders.map((o) => (o.id === updated.id ? updated : o));
        this.selectedStages[updated.id] = updated.orderStage;
        this.updatingOrderId = null;
        this.feedbackMessage = `Order #${updated.id.slice(-6).toUpperCase()} moved to ${this.formatStage(updated.orderStage)}.`;
        this.loadAnalytics();
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.updatingOrderId = null;
        this.errorMessage = err?.error?.message || 'Failed to update order stage.';
        this.cdr.detectChanges();
      }
    });
  }

  loadDishes(): void {
    this.loadingDishes = true;
    this.dishService
      .getAllDishes()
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
        error: (err) => {
          this.errorMessage = err?.error?.message || 'Unable to load dish inventory.';
          this.loadingDishes = false;
          this.cdr.detectChanges();
        }
      });
  }

  startEdit(dish: Dish): void {
    this.editingDishId = dish.id;
    this.dishForm = {
      title: dish.title,
      summary: dish.summary,
      unitPrice: dish.unitPrice,
      cuisineCategory: dish.cuisineCategory,
      prepMinutes: dish.prepMinutes,
      dietaryTags: [...dish.dietaryTags],
      isAvailable: dish.isAvailable,
      dailyStock: dish.dailyStock ?? 25
    };
    this.tagsInput = dish.dietaryTags.join(', ');
    this.clearNotices();
  }

  resetForm(): void {
    this.editingDishId = null;
    this.dishForm = this.blankDishForm();
    this.tagsInput = '';
  }

  saveDish(): void {
    const tags = this.tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter((t) => t.length > 0);

    const payload: DishRequest = {
      ...this.dishForm,
      unitPrice: Number(this.dishForm.unitPrice),
      prepMinutes: Number(this.dishForm.prepMinutes),
      dietaryTags: tags,
      isAvailable: this.dishForm.isAvailable ?? true,
      dailyStock: Number(this.dishForm.dailyStock ?? 25)
    };

    this.savingDish = true;
    this.clearNotices();

    const request$ = this.editingDishId
      ? this.dishService.updateDish(this.editingDishId, payload)
      : this.dishService.createDish(payload);

    request$.subscribe({
      next: (saved) => {
        if (this.editingDishId) {
          this.dishes = this.dishes.map((d) => (d.id === saved.id ? saved : d));
          this.feedbackMessage = `Updated "${saved.title}".`;
        } else {
          this.dishes = [...this.dishes, saved];
          this.feedbackMessage = `Created "${saved.title}".`;
        }
        this.savingDish = false;
        this.resetForm();
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.savingDish = false;
        this.errorMessage = err?.error?.message || 'Unable to save dish.';
        this.cdr.detectChanges();
      }
    });
  }

  deleteDish(dish: Dish): void {
    this.clearNotices();
    this.dishService.deleteDish(dish.id).subscribe({
      next: () => {
        this.dishes = this.dishes.filter((d) => d.id !== dish.id);
        if (this.editingDishId === dish.id) {
          this.resetForm();
        }
        this.feedbackMessage = `Deleted "${dish.title}".`;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.errorMessage = err?.error?.message || 'Unable to delete dish.';
        this.cdr.detectChanges();
      }
    });
  }

  formatStage(stage: OrderStage): string {
    return stage.replace(/_/g, ' ');
  }

  stageBadgeClass(stage: OrderStage): string {
    switch (stage) {
      case 'PENDING_PAYMENT':
        return 'badge-warning';
      case 'RECEIVED':
        return 'badge-neutral';
      case 'IN_KITCHEN':
        return 'badge-warning';
      case 'DISPATCHED':
        return 'badge-info';
      case 'COMPLETED':
        return 'badge-success';
      case 'CANCELLED':
      case 'PAYMENT_FAILED':
        return 'badge-danger';
    }
  }

  private blankDishForm(): DishRequest {
    return {
      title: '',
      summary: '',
      unitPrice: 12.0,
      cuisineCategory: '',
      prepMinutes: 25,
      dietaryTags: [],
      isAvailable: true,
      dailyStock: 25
    };
  }

  private clearNotices(): void {
    this.feedbackMessage = '';
    this.errorMessage = '';
  }
}
