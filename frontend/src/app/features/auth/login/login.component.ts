import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <section class="auth-page">
      <div class="card auth-card">
        <div class="auth-head">
          <h1>Welcome back</h1>
          <p>Log in to order homestyle tiffins or manage the kitchen.</p>
        </div>

        <div class="demo-bar">
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            data-testid="fill-admin-demo-btn"
            (click)="fillDemo('admin')"
          >
            Fill Admin Demo
          </button>
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            data-testid="fill-customer-demo-btn"
            (click)="fillDemo('customer')"
          >
            Fill Customer Demo
          </button>
        </div>

        @if (errorMessage) {
          <div class="alert alert-error" data-testid="login-error-banner">
            {{ errorMessage }}
          </div>
        }

        <form class="auth-form" (ngSubmit)="submit()">
          <div class="field">
            <label for="login-email">Email</label>
            <input
              id="login-email"
              name="email"
              type="email"
              class="input"
              required
              [(ngModel)]="email"
              placeholder="you@tiffingrid.io"
              data-testid="login-email-input"
            />
          </div>

          <div class="field">
            <label for="login-password">Password</label>
            <input
              id="login-password"
              name="password"
              type="password"
              class="input"
              required
              [(ngModel)]="password"
              placeholder="Enter password"
              data-testid="login-password-input"
            />
          </div>

          <button
            type="submit"
            class="btn btn-primary submit-btn"
            [disabled]="submitting"
            data-testid="login-submit-btn"
          >
            {{ submitting ? 'Signing in...' : 'Log In' }}
          </button>
        </form>

        <p class="auth-switch">
          New to TiffinGrid?
          <a routerLink="/signup" data-testid="goto-signup-link">Create an account</a>
        </p>
      </div>
    </section>
  `,
  styles: [`
    .auth-page {
      min-height: calc(100vh - 150px);
      display: grid;
      place-items: center;
      padding: 2rem 1.25rem;
    }

    .auth-card {
      width: 100%;
      max-width: 440px;
      padding: 2rem;
      display: flex;
      flex-direction: column;
      gap: 1.15rem;
    }

    .auth-head h1 {
      margin: 0;
      font-size: 1.6rem;
      letter-spacing: -0.02em;
    }

    .auth-head p {
      margin: 0.3rem 0 0;
      color: var(--text-muted);
      font-size: 0.92rem;
    }

    .demo-bar {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.6rem;
    }

    .auth-form {
      display: flex;
      flex-direction: column;
      gap: 0.95rem;
    }

    .submit-btn {
      width: 100%;
      margin-top: 0.25rem;
      padding: 0.72rem 1rem;
    }

    .auth-switch {
      margin: 0;
      text-align: center;
      font-size: 0.88rem;
      color: var(--text-muted);
    }

    .auth-switch a {
      color: var(--accent);
      font-weight: 600;
    }
  `]
})
export class LoginComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  email = '';
  password = '';
  submitting = false;
  errorMessage = '';

  ngOnInit(): void {
    const demo = this.route.snapshot.queryParamMap.get('demo');
    if (demo === 'admin' || demo === 'customer') {
      this.fillDemo(demo);
    }
  }

  fillDemo(kind: 'admin' | 'customer'): void {
    this.errorMessage = '';
    if (kind === 'admin') {
      this.email = 'admin@tiffingrid.io';
      this.password = 'Admin@123';
    } else {
      this.email = 'customer@tiffingrid.io';
      this.password = 'Cust@123';
    }
  }

  submit(): void {
    if (!this.email.trim() || !this.password) {
      this.errorMessage = 'Please enter both email and password.';
      return;
    }

    this.submitting = true;
    this.errorMessage = '';

    this.authService.login({ email: this.email.trim(), password: this.password }).subscribe({
      next: (res) => {
        this.submitting = false;
        const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
        if (returnUrl) {
          void this.router.navigateByUrl(returnUrl);
          return;
        }
        void this.router.navigate([res.role === 'KITCHEN_ADMIN' ? '/admin' : '/menu']);
      },
      error: (err) => {
        this.submitting = false;
        this.errorMessage = err?.error?.message || 'Invalid email or password.';
      }
    });
  }
}
