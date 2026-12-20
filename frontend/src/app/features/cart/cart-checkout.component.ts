import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import {
  CartItem,
  FoodOrder,
  PaymentEventType,
  PaymentIntentResponse
} from '../../core/models/food-order.model';
import { AuthService } from '../../core/services/auth.service';
import { OrderStateService } from '../../core/services/order-state.service';

@Component({
  selector: 'app-cart-checkout',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <section class="page-container">
      <div class="page-header">
        <div>
          <h1>Your Tiffin Cart</h1>
          <p>Adjust quantities, customize spice notes, and complete test-mode checkout.</p>
        </div>
        @if ((cart$ | async)?.length) {
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            data-testid="clear-cart-btn"
            (click)="clearCart()"
          >
            Clear Cart
          </button>
        }
      </div>

      @if (errorMessage) {
        <div class="alert alert-error banner-gap" data-testid="cart-error-banner">
          {{ errorMessage }}
        </div>
      }

      @if (cart$ | async; as items) {
        @if (items.length === 0 && !activeOrder) {
          <div class="card empty-state" data-testid="cart-empty">
            <h2>Your cart is empty</h2>
            <p>Browse the daily menu to add fresh homestyle dishes.</p>
            <a routerLink="/menu" class="btn btn-primary" data-testid="browse-menu-btn">
              Browse Menu
            </a>
          </div>
        } @else if (items.length > 0) {
          <div class="cart-layout">
            <div class="items-col">
              @for (item of items; track item.dish.id) {
                <article class="card cart-item" [attr.data-testid]="'cart-item-' + item.dish.id">
                  <div class="item-main">
                    <div class="item-info">
                      <span class="badge badge-accent">{{ item.dish.cuisineCategory }}</span>
                      <h3>{{ item.dish.title }}</h3>
                      <span class="unit-price">
                        \${{ item.dish.unitPrice | number: '1.2-2' }} each
                      </span>
                    </div>

                    <div class="item-controls">
                      <div class="stepper">
                        <button
                          type="button"
                          class="btn btn-secondary btn-sm"
                          [attr.data-testid]="'qty-dec-' + item.dish.id"
                          (click)="changeQty(item, -1)"
                        >
                          −
                        </button>
                        <span
                          class="qty-val"
                          [attr.data-testid]="'qty-value-' + item.dish.id"
                        >
                          {{ item.qty }}
                        </span>
                        <button
                          type="button"
                          class="btn btn-secondary btn-sm"
                          [attr.data-testid]="'qty-inc-' + item.dish.id"
                          (click)="changeQty(item, 1)"
                        >
                          +
                        </button>
                      </div>

                      <div class="line-total">
                        \${{ item.dish.unitPrice * item.qty | number: '1.2-2' }}
                      </div>

                      <button
                        type="button"
                        class="btn btn-danger btn-sm"
                        [attr.data-testid]="'remove-item-' + item.dish.id"
                        (click)="removeItem(item.dish.id)"
                      >
                        Remove
                      </button>
                    </div>
                  </div>

                  <div class="note-row">
                    <input
                      type="text"
                      class="input"
                      [ngModel]="item.spiceNote ?? ''"
                      (ngModelChange)="updateNote(item.dish.id, $event)"
                      placeholder="Spice note or prep instruction..."
                      [attr.data-testid]="'cart-spice-note-' + item.dish.id"
                    />
                  </div>
                </article>
              }
            </div>

            <aside class="card summary-card">
              <h2>Order Summary</h2>

              <div class="summary-row">
                <span>Items ({{ (cartCount$ | async) ?? 0 }})</span>
                <span data-testid="cart-subtotal">
                  \${{ (cartTotal$ | async) ?? 0 | number: '1.2-2' }}
                </span>
              </div>

              <div class="summary-row total-row">
                <span>Estimated Total</span>
                <span data-testid="cart-total">
                  \${{ (cartTotal$ | async) ?? 0 | number: '1.2-2' }}
                </span>
              </div>
              <p class="price-note">
                Placing your order reserves daily stock temporarily in <strong>PENDING_PAYMENT</strong>
                using live server prices until checkout is confirmed.
              </p>

              <div class="field">
                <label for="drop-address">Delivery address</label>
                <textarea
                  id="drop-address"
                  rows="3"
                  class="textarea"
                  [(ngModel)]="dropAddress"
                  placeholder="Enter building, floor, street address..."
                  data-testid="drop-address-input"
                ></textarea>
              </div>

              <button
                type="button"
                class="btn btn-primary checkout-btn"
                [disabled]="submitting"
                data-testid="place-order-btn"
                (click)="placeOrder()"
              >
                {{
                  submitting
                    ? 'Reserving stock...'
                    : authService.isLoggedIn()
                      ? 'Place Order & Pay'
                      : 'Log In to Place Order'
                }}
              </button>
            </aside>
          </div>
        }
      }

      @if (activeOrder && paymentIntent) {
        <div class="modal-backdrop" role="dialog" aria-modal="true" data-testid="payment-modal">
          <div class="card modal-card">
            <div class="modal-head">
              <div>
                <span class="badge badge-warning">Test Checkout Mode</span>
                <h2>Complete Payment</h2>
              </div>
              <strong class="modal-amount">
                \${{ paymentIntent.amount | number: '1.2-2' }}
              </strong>
            </div>

            <div class="intent-box">
              <div class="intent-row">
                <span class="intent-label">Order</span>
                <strong>#{{ activeOrder.id.slice(-6).toUpperCase() }}</strong>
              </div>
              <div class="intent-row">
                <span class="intent-label">Payment ID</span>
                <code data-testid="payment-intent-id">{{ paymentIntent.orderPaymentId }}</code>
              </div>
              <div class="intent-row">
                <span class="intent-label">Current Stage</span>
                <span
                  class="badge"
                  [class.badge-warning]="activeOrder.orderStage === 'PENDING_PAYMENT'"
                  [class.badge-success]="activeOrder.orderStage === 'RECEIVED'"
                  [class.badge-danger]="activeOrder.orderStage === 'PAYMENT_FAILED'"
                  data-testid="payment-modal-stage"
                >
                  {{ activeOrder.orderStage }}
                </span>
              </div>
            </div>

            <p class="modal-note">
              Daily stock is reserved while awaiting payment. Simulating a declined card releases
              the reserved stock immediately back to the menu.
            </p>

            @if (paymentResultMessage) {
              <div
                class="alert"
                [class.alert-success]="paymentSucceeded"
                [class.alert-error]="!paymentSucceeded"
                data-testid="payment-result-banner"
              >
                {{ paymentResultMessage }}
              </div>
            }

            @if (!paymentSettled) {
              <div class="modal-actions">
                <button
                  type="button"
                  class="btn btn-primary"
                  [disabled]="processingPayment"
                  data-testid="simulate-pay-success-btn"
                  (click)="simulatePayment('PAYMENT_SUCCEEDED')"
                >
                  {{ processingPayment ? 'Processing...' : 'Simulate Successful Payment' }}
                </button>
                <button
                  type="button"
                  class="btn btn-danger"
                  [disabled]="processingPayment"
                  data-testid="simulate-pay-fail-btn"
                  (click)="simulatePayment('PAYMENT_FAILED')"
                >
                  {{ processingPayment ? 'Processing...' : 'Simulate Declined Card' }}
                </button>
              </div>
            } @else {
              <div class="modal-actions">
                <button
                  type="button"
                  class="btn btn-primary"
                  data-testid="payment-go-orders-btn"
                  (click)="goToOrders()"
                >
                  View My Orders
                </button>
                <button
                  type="button"
                  class="btn btn-secondary"
                  data-testid="payment-go-menu-btn"
                  (click)="goToMenu()"
                >
                  Back to Menu
                </button>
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

    .cart-layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 340px;
      gap: 1.25rem;
      align-items: start;
    }

    .items-col {
      display: flex;
      flex-direction: column;
      gap: 0.9rem;
    }

    .cart-item {
      padding: 1.15rem;
      display: flex;
      flex-direction: column;
      gap: 0.8rem;
    }

    .item-main {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 1rem;
    }

    .item-info h3 {
      margin: 0.35rem 0 0.15rem;
      font-size: 1.05rem;
    }

    .unit-price {
      font-size: 0.86rem;
      color: var(--text-muted);
    }

    .item-controls {
      display: flex;
      align-items: center;
      gap: 0.85rem;
    }

    .stepper {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
    }

    .qty-val {
      min-width: 24px;
      text-align: center;
      font-weight: 700;
    }

    .line-total {
      min-width: 68px;
      text-align: right;
      font-weight: 700;
      color: var(--text);
    }

    .summary-card {
      padding: 1.35rem;
      display: flex;
      flex-direction: column;
      gap: 0.95rem;
      position: sticky;
      top: 84px;
    }

    .summary-card h2 {
      margin: 0;
      font-size: 1.18rem;
    }

    .summary-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 0.95rem;
    }

    .total-row {
      padding-top: 0.7rem;
      border-top: 1px solid var(--border);
      font-weight: 800;
      font-size: 1.1rem;
    }

    .price-note {
      margin: 0;
      font-size: 0.78rem;
      color: var(--text-muted);
    }

    .checkout-btn {
      width: 100%;
      padding: 0.75rem 1rem;
    }

    .modal-backdrop {
      position: fixed;
      inset: 0;
      z-index: 60;
      background: rgba(30, 35, 40, 0.55);
      backdrop-filter: blur(4px);
      display: grid;
      place-items: center;
      padding: 1.25rem;
    }

    .modal-card {
      width: 100%;
      max-width: 480px;
      padding: 1.6rem;
      display: flex;
      flex-direction: column;
      gap: 1rem;
      box-shadow: var(--shadow-lg);
    }

    .modal-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 1rem;
    }

    .modal-head h2 {
      margin: 0.35rem 0 0;
      font-size: 1.4rem;
    }

    .modal-amount {
      font-size: 1.5rem;
      color: var(--accent);
    }

    .intent-box {
      background: var(--surface-muted);
      border-radius: var(--radius-sm);
      padding: 0.85rem 1rem;
      display: flex;
      flex-direction: column;
      gap: 0.45rem;
      font-size: 0.88rem;
    }

    .intent-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.75rem;
    }

    .intent-label {
      color: var(--text-muted);
      font-weight: 600;
    }

    .modal-note {
      margin: 0;
      font-size: 0.84rem;
      color: var(--text-muted);
    }

    .modal-actions {
      display: grid;
      grid-template-columns: 1fr;
      gap: 0.6rem;
    }

    @media (max-width: 860px) {
      .cart-layout {
        grid-template-columns: 1fr;
      }

      .summary-card {
        position: static;
      }
    }
  `]
})
export class CartCheckoutComponent {
  readonly authService = inject(AuthService);
  private readonly orderState = inject(OrderStateService);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly cart$ = this.orderState.cart$;
  readonly cartCount$ = this.orderState.cartCount$;
  readonly cartTotal$ = this.orderState.cartTotal$;

  dropAddress = '';
  submitting = false;
  errorMessage = '';

  activeOrder: FoodOrder | null = null;
  paymentIntent: PaymentIntentResponse | null = null;
  processingPayment = false;
  paymentSettled = false;
  paymentSucceeded = false;
  paymentResultMessage = '';

  changeQty(item: CartItem, delta: number): void {
    this.orderState.updateQty(item.dish.id, item.qty + delta);
  }

  updateNote(dishId: string, note: string): void {
    this.orderState.updateSpiceNote(dishId, note);
  }

  removeItem(dishId: string): void {
    this.orderState.removeItem(dishId);
  }

  clearCart(): void {
    this.orderState.clearCart();
  }

  placeOrder(): void {
    if (!this.authService.isLoggedIn()) {
      void this.router.navigate(['/login'], { queryParams: { returnUrl: '/cart' } });
      return;
    }

    if (!this.dropAddress.trim()) {
      this.errorMessage = 'Please enter a delivery address before placing your order.';
      return;
    }

    this.submitting = true;
    this.errorMessage = '';
    this.paymentResultMessage = '';
    this.paymentSettled = false;

    this.orderState
      .placeOrder(this.dropAddress)
      .pipe(
        finalize(() => {
          this.submitting = false;
          this.cdr.detectChanges();
        })
      )
      .subscribe({
        next: (order) => {
          this.activeOrder = order;
          this.dropAddress = '';
          this.createIntentForOrder(order.id);
        },
        error: (err) => {
          this.errorMessage = err?.error?.message || 'Unable to place order. Please try again.';
          this.cdr.detectChanges();
        }
      });
  }

  simulatePayment(eventType: PaymentEventType): void {
    if (!this.activeOrder) {
      return;
    }
    this.processingPayment = true;
    this.paymentResultMessage = '';

    this.orderState
      .simulatePayment(this.activeOrder.id, eventType)
      .pipe(
        finalize(() => {
          this.processingPayment = false;
          this.cdr.detectChanges();
        })
      )
      .subscribe({
        next: (updated) => {
          this.activeOrder = updated;
          this.paymentSettled = true;
          this.paymentSucceeded = updated.orderStage === 'RECEIVED';
          this.paymentResultMessage = this.paymentSucceeded
            ? 'Payment succeeded! Your order has been sent to the kitchen.'
            : 'Card declined. Reserved daily stock has been automatically restored to the menu.';
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.paymentResultMessage =
            err?.error?.message || 'Could not process test payment outcome.';
          this.paymentSucceeded = false;
          this.cdr.detectChanges();
        }
      });
  }

  goToOrders(): void {
    this.closeModal();
    void this.router.navigate(['/orders']);
  }

  goToMenu(): void {
    this.closeModal();
    void this.router.navigate(['/menu']);
  }

  private createIntentForOrder(orderId: string): void {
    this.orderState.createPaymentIntent(orderId).subscribe({
      next: (intent) => {
        this.paymentIntent = intent;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.errorMessage = err?.error?.message || 'Order created, but failed to start checkout.';
        this.cdr.detectChanges();
      }
    });
  }

  private closeModal(): void {
    this.activeOrder = null;
    this.paymentIntent = null;
    this.paymentSettled = false;
    this.paymentSucceeded = false;
    this.paymentResultMessage = '';
  }
}
