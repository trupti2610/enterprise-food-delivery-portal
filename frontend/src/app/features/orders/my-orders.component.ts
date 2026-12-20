import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, NgZone, OnDestroy, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { FoodOrder, OrderEvent, OrderStage } from '../../core/models/food-order.model';
import { AuthService } from '../../core/services/auth.service';
import { OrderStateService } from '../../core/services/order-state.service';

const STAGE_FLOW: OrderStage[] = ['RECEIVED', 'IN_KITCHEN', 'DISPATCHED', 'COMPLETED'];

@Component({
  selector: 'app-my-orders',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <section class="page-container">
      <div class="page-header">
        <div>
          <h1>My Orders</h1>
          <p>Track your past and live tiffin orders from kitchen to doorstep.</p>
        </div>
        <div class="header-actions">
          <span
            class="badge"
            [class.badge-success]="liveConnected"
            [class.badge-neutral]="!liveConnected"
            data-testid="orders-live-badge"
          >
            {{ liveConnected ? '● Live' : 'Offline' }}
          </span>
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            data-testid="refresh-orders-btn"
            (click)="loadOrders()"
          >
            Refresh
          </button>
        </div>
      </div>

      @if (loading) {
        <div class="card empty-state" data-testid="orders-loading">
          Loading your orders...
        </div>
      } @else if (errorMessage) {
        <div class="alert alert-error" data-testid="orders-error-banner">
          {{ errorMessage }}
        </div>
      } @else if (orders.length === 0) {
        <div class="card empty-state" data-testid="orders-empty">
          <h2>No orders yet</h2>
          <p>Place your first tiffin order from the menu to see progress here.</p>
          <a routerLink="/menu" class="btn btn-primary" data-testid="orders-browse-menu-btn">
            Order Now
          </a>
        </div>
      } @else {
        <div class="orders-list">
          @for (order of orders; track order.id) {
            <article class="card order-card" [attr.data-testid]="'order-card-' + order.id">
              <div class="order-head">
                <div>
                  <div class="order-id">Order #{{ order.id.slice(-6).toUpperCase() }}</div>
                  <div class="order-meta">
                    {{ order.placedAt | date: 'medium' }} · {{ order.dropAddress }}
                  </div>
                </div>
                <div class="order-head-right">
                  <span
                    class="badge"
                    [ngClass]="stageBadgeClass(order.orderStage)"
                    [attr.data-testid]="'order-stage-badge-' + order.id"
                  >
                    {{ formatStage(order.orderStage) }}
                  </span>
                  <strong class="order-total" [attr.data-testid]="'order-total-' + order.id">
                    \${{ order.grandTotal | number: '1.2-2' }}
                  </strong>
                </div>
              </div>

              @if (order.orderStage === 'CANCELLED') {
                <div class="alert alert-error" data-testid="order-cancelled-note">
                  This order was cancelled.
                </div>
              } @else if (order.orderStage === 'PAYMENT_FAILED') {
                <div class="alert alert-error" data-testid="order-payment-failed-note">
                  Payment declined — reserved dish stock was automatically restored.
                </div>
              } @else if (order.orderStage === 'PENDING_PAYMENT') {
                <div class="alert" style="background: var(--warning-soft); color: var(--warning); border-color: #fde68a;" data-testid="order-pending-payment-note">
                  Awaiting payment confirmation. Daily stock is temporarily reserved.
                </div>
              } @else {
                <div class="progress-track" [attr.data-testid]="'order-progress-' + order.id">
                  @for (step of stageFlow; track step; let i = $index) {
                    <div
                      class="progress-step"
                      [class.done]="stageIndex(order.orderStage) >= i"
                      [class.current]="stageIndex(order.orderStage) === i"
                    >
                      <span class="step-dot"></span>
                      <span class="step-label">{{ formatStage(step) }}</span>
                    </div>
                  }
                </div>
              }

              <div class="line-list">
                @for (line of order.items; track line.dishId) {
                  <div class="line-row">
                    <div>
                      <strong>{{ line.qty }}× {{ line.dishTitle }}</strong>
                      @if (line.spiceNote) {
                        <span class="spice-tag">Note: {{ line.spiceNote }}</span>
                      }
                    </div>
                    <span>\${{ line.lockedPrice * line.qty | number: '1.2-2' }}</span>
                  </div>
                }
              </div>
            </article>
          }
        </div>
      }
    </section>
  `,
  styles: [`
    .header-actions {
      display: flex;
      align-items: center;
      gap: 0.55rem;
    }

    .orders-list {
      display: flex;
      flex-direction: column;
      gap: 1.1rem;
    }

    .order-card {
      padding: 1.3rem;
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .order-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      flex-wrap: wrap;
      gap: 0.75rem;
    }

    .order-id {
      font-weight: 800;
      font-size: 1.05rem;
    }

    .order-meta {
      font-size: 0.85rem;
      color: var(--text-muted);
      margin-top: 0.15rem;
    }

    .order-head-right {
      display: flex;
      align-items: center;
      gap: 0.7rem;
    }

    .order-total {
      font-size: 1.1rem;
    }

    .progress-track {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 0.5rem;
      padding: 0.85rem 0.65rem;
      background: var(--surface-muted);
      border-radius: var(--radius-sm);
    }

    .progress-step {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.35rem;
      text-align: center;
      color: var(--text-muted);
      font-size: 0.76rem;
      font-weight: 600;
    }

    .step-dot {
      width: 14px;
      height: 14px;
      border-radius: 999px;
      background: #d2cbc1;
      border: 2px solid #fff;
    }

    .progress-step.done {
      color: var(--success);
    }

    .progress-step.done .step-dot {
      background: var(--success);
    }

    .progress-step.current {
      color: var(--accent);
    }

    .progress-step.current .step-dot {
      background: var(--accent);
      box-shadow: 0 0 0 4px rgba(217, 93, 36, 0.2);
    }

    .line-list {
      display: flex;
      flex-direction: column;
      gap: 0.45rem;
      padding-top: 0.65rem;
      border-top: 1px solid var(--surface-muted);
    }

    .line-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 0.9rem;
      gap: 1rem;
    }

    .spice-tag {
      margin-left: 0.5rem;
      font-size: 0.8rem;
      color: var(--text-muted);
    }

    @media (max-width: 600px) {
      .progress-track {
        grid-template-columns: repeat(2, 1fr);
        row-gap: 0.75rem;
      }
    }
  `]
})
export class MyOrdersComponent implements OnInit, OnDestroy {
  private readonly orderState = inject(OrderStateService);
  private readonly authService = inject(AuthService);
  private readonly ngZone = inject(NgZone);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly stageFlow = STAGE_FLOW;
  orders: FoodOrder[] = [];
  loading = true;
  errorMessage = '';
  liveConnected = false;

  private eventSource: EventSource | null = null;

  ngOnInit(): void {
    this.loadOrders();
    this.connectOrderStream();
  }

  ngOnDestroy(): void {
    this.closeOrderStream();
  }

  private connectOrderStream(): void {
    const token = this.authService.token;
    if (!token) {
      return;
    }
    this.closeOrderStream();
    const source = this.orderState.openCustomerOrderStream(token);
    this.eventSource = source;

    source.addEventListener('CONNECTED', () => {
      this.ngZone.run(() => {
        this.liveConnected = true;
        this.cdr.detectChanges();
      });
    });

    source.addEventListener('ORDER_CREATED', (evt: MessageEvent) => {
      this.handleOrderEvent(evt);
    });

    source.addEventListener('STAGE_UPDATED', (evt: MessageEvent) => {
      this.handleOrderEvent(evt);
    });

    source.onerror = () => {
      this.ngZone.run(() => {
        this.liveConnected = false;
        this.cdr.detectChanges();
      });
    };
  }

  private handleOrderEvent(evt: MessageEvent): void {
    try {
      const payload = JSON.parse(evt.data) as OrderEvent;
      if (!payload?.order?.id) {
        return;
      }
      this.ngZone.run(() => {
        const idx = this.orders.findIndex((o) => o.id === payload.order.id);
        if (idx >= 0) {
          this.orders = this.orders.map((o) => (o.id === payload.order.id ? payload.order : o));
        } else {
          this.orders = [payload.order, ...this.orders];
        }
        this.loading = false;
        this.cdr.detectChanges();
      });
    } catch {
      // Ignore malformed SSE payloads
    }
  }

  private closeOrderStream(): void {
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
    this.liveConnected = false;
  }

  loadOrders(): void {
    this.loading = true;
    this.errorMessage = '';
    this.cdr.markForCheck();

    this.orderState
      .getMyOrders()
      .pipe(
        finalize(() => {
          this.loading = false;
          this.cdr.detectChanges();
        })
      )
      .subscribe({
        next: (list) => {
          this.orders = Array.isArray(list) ? list : [];
          this.loading = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.orders = [];
          this.errorMessage =
            err?.status === 401
              ? 'Your session has expired. Please log in again to view your orders.'
              : err?.error?.message || 'Unable to load order history.';
          this.loading = false;
          this.cdr.detectChanges();
        }
      });
  }

  stageIndex(stage: OrderStage): number {
    return this.stageFlow.indexOf(stage);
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
}
