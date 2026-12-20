import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CartItem } from '../../core/models/food-order.model';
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
          <p>Adjust quantities, customize spice notes, and place your order.</p>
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
        @if (items.length === 0) {
          <div class="card empty-state" data-testid="cart-empty">
            <h2>Your cart is empty</h2>
            <p>Browse the daily menu to add fresh homestyle dishes.</p>
            <a routerLink="/menu" class="btn btn-primary" data-testid="browse-menu-btn">
              Browse Menu
            </a>
          </div>
        } @else {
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
                Final total is calculated and locked by the kitchen server using live prices.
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
                {{ submitting ? 'Placing order...' : (authService.isLoggedIn() ? 'Place Order' : 'Log In to Place Order') }}
              </button>
            </aside>
          </div>
        }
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

  readonly cart$ = this.orderState.cart$;
  readonly cartCount$ = this.orderState.cartCount$;
  readonly cartTotal$ = this.orderState.cartTotal$;

  dropAddress = '';
  submitting = false;
  errorMessage = '';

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

    this.orderState.placeOrder(this.dropAddress).subscribe({
      next: () => {
        this.submitting = false;
        this.dropAddress = '';
        void this.router.navigate(['/orders']);
      },
      error: (err) => {
        this.submitting = false;
        this.errorMessage = err?.error?.message || 'Unable to place order. Please try again.';
      }
    });
  }
}
