import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { OrderStateService } from '../../../core/services/order-state.service';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive],
  template: `
    <header class="navbar-wrap">
      <div class="navbar-inner">
        <a routerLink="/menu" class="brand" data-testid="nav-brand-link">
          <span class="brand-mark" aria-hidden="true">TG</span>
          <span class="brand-text">TiffinGrid</span>
        </a>

        <button
          type="button"
          class="mobile-toggle btn btn-secondary btn-sm"
          data-testid="nav-mobile-toggle"
          (click)="mobileOpen = !mobileOpen"
          [attr.aria-expanded]="mobileOpen"
        >
          {{ mobileOpen ? 'Close' : 'Menu' }}
        </button>

        <nav class="nav-links" [class.open]="mobileOpen">
          <a
            routerLink="/menu"
            routerLinkActive="active"
            class="nav-link"
            data-testid="nav-menu-link"
            (click)="mobileOpen = false"
          >
            Menu
          </a>

          @if (account$ | async; as account) {
            <a
              routerLink="/orders"
              routerLinkActive="active"
              class="nav-link"
              data-testid="nav-orders-link"
              (click)="mobileOpen = false"
            >
              My Orders
            </a>

            <a
              routerLink="/subscriptions"
              routerLinkActive="active"
              class="nav-link"
              data-testid="nav-subscriptions-link"
              (click)="mobileOpen = false"
            >
              Tiffin Plans
            </a>

            @if (account.role === 'KITCHEN_ADMIN') {
              <a
                routerLink="/admin"
                routerLinkActive="active"
                class="nav-link"
                data-testid="nav-admin-link"
                (click)="mobileOpen = false"
              >
                Kitchen Admin
              </a>
            }
          }

          <a
            routerLink="/cart"
            routerLinkActive="active"
            class="nav-link cart-link"
            data-testid="nav-cart-link"
            (click)="mobileOpen = false"
          >
            <span>Cart</span>
            <span class="cart-pill" data-testid="nav-cart-count">
              {{ (cartCount$ | async) ?? 0 }}
            </span>
          </a>

          <div class="nav-auth">
            @if (account$ | async; as account) {
              <div class="user-chip">
                <span class="user-name" data-testid="nav-user-name">{{ account.fullName }}</span>
                <span
                  class="badge"
                  [class.badge-accent]="account.role === 'KITCHEN_ADMIN'"
                  [class.badge-neutral]="account.role === 'CUSTOMER'"
                  data-testid="nav-role-badge"
                >
                  {{ account.role === 'KITCHEN_ADMIN' ? 'Admin' : 'Customer' }}
                </span>
              </div>
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                data-testid="nav-logout-btn"
                (click)="logout()"
              >
                Logout
              </button>
            } @else {
              <a
                routerLink="/login"
                routerLinkActive="active"
                class="btn btn-secondary btn-sm"
                data-testid="nav-login-link"
                (click)="mobileOpen = false"
              >
                Log In
              </a>
              <a
                routerLink="/signup"
                routerLinkActive="active"
                class="btn btn-primary btn-sm"
                data-testid="nav-signup-link"
                (click)="mobileOpen = false"
              >
                Sign Up
              </a>
            }
          </div>
        </nav>
      </div>
    </header>
  `,
  styles: [`
    .navbar-wrap {
      position: sticky;
      top: 0;
      z-index: 40;
      background: rgba(255, 255, 255, 0.94);
      backdrop-filter: blur(10px);
      border-bottom: 1px solid var(--border);
    }

    .navbar-inner {
      max-width: var(--max-width);
      margin: 0 auto;
      padding: 0.75rem 1.25rem;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      flex-wrap: wrap;
    }

    .brand {
      display: inline-flex;
      align-items: center;
      gap: 0.55rem;
      font-weight: 800;
      font-size: 1.15rem;
      letter-spacing: -0.02em;
    }

    .brand-mark {
      width: 34px;
      height: 34px;
      border-radius: 10px;
      background: var(--accent);
      color: #fff;
      display: grid;
      place-items: center;
      font-size: 0.85rem;
      font-weight: 800;
    }

    .mobile-toggle {
      display: none;
    }

    .nav-links {
      display: flex;
      align-items: center;
      gap: 0.4rem;
      flex-wrap: wrap;
    }

    .nav-link {
      padding: 0.42rem 0.75rem;
      border-radius: var(--radius-sm);
      font-size: 0.9rem;
      font-weight: 600;
      color: var(--text-muted);
      transition: background-color 0.15s ease, color 0.15s ease;
    }

    .nav-link:hover,
    .nav-link.active {
      color: var(--text);
      background: var(--surface-muted);
    }

    .cart-link {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
    }

    .cart-pill {
      min-width: 20px;
      height: 20px;
      padding: 0 0.4rem;
      border-radius: 999px;
      background: var(--accent);
      color: #fff;
      font-size: 0.72rem;
      font-weight: 700;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }

    .nav-auth {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin-left: 0.45rem;
      padding-left: 0.65rem;
      border-left: 1px solid var(--border);
    }

    .user-chip {
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      font-size: 0.86rem;
    }

    .user-name {
      font-weight: 600;
      color: var(--text);
    }

    @media (max-width: 780px) {
      .mobile-toggle {
        display: inline-flex;
      }

      .nav-links {
        display: none;
        width: 100%;
        flex-direction: column;
        align-items: stretch;
        padding-top: 0.65rem;
        border-top: 1px solid var(--border);
      }

      .nav-links.open {
        display: flex;
      }

      .nav-auth {
        margin-left: 0;
        padding-left: 0;
        padding-top: 0.5rem;
        border-left: none;
        border-top: 1px solid var(--border);
        flex-wrap: wrap;
        justify-content: space-between;
      }
    }
  `]
})
export class NavbarComponent {
  private readonly authService = inject(AuthService);
  private readonly orderState = inject(OrderStateService);
  private readonly router = inject(Router);

  readonly account$ = this.authService.currentAccount$;
  readonly cartCount$ = this.orderState.cartCount$;
  mobileOpen = false;

  logout(): void {
    this.authService.logout();
    this.mobileOpen = false;
    void this.router.navigate(['/menu']);
  }
}
