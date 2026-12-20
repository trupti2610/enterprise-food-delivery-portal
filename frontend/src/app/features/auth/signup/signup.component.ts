import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-signup',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <section class="auth-page">
      <div class="card auth-card">
        <div class="auth-head">
          <h1>Create your account</h1>
          <p>Sign up to place daily tiffin orders and track delivery live.</p>
        </div>

        <div class="demo-bar">
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            data-testid="fill-admin-demo-btn"
            (click)="goToDemo('admin')"
          >
            Fill Admin Demo
          </button>
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            data-testid="fill-customer-demo-btn"
            (click)="goToDemo('customer')"
          >
            Fill Customer Demo
          </button>
        </div>

        @if (errorMessage) {
          <div class="alert alert-error" data-testid="signup-error-banner">
            {{ errorMessage }}
          </div>
        }

        <form class="auth-form" (ngSubmit)="submit()">
          <div class="field">
            <label for="signup-name">Full name</label>
            <input
              id="signup-name"
              name="fullName"
              type="text"
              class="input"
              required
              [(ngModel)]="fullName"
              placeholder="Aarav Sharma"
              data-testid="signup-name-input"
            />
          </div>

          <div class="field">
            <label for="signup-email">Email</label>
            <input
              id="signup-email"
              name="email"
              type="email"
              class="input"
              required
              [(ngModel)]="email"
              placeholder="aarav@example.com"
              data-testid="signup-email-input"
            />
          </div>

          <div class="field">
            <label for="signup-password">Password</label>
            <input
              id="signup-password"
              name="password"
              type="password"
              class="input"
              required
              minlength="6"
              [(ngModel)]="password"
              placeholder="At least 6 characters"
              data-testid="signup-password-input"
            />
          </div>

          <button
            type="submit"
            class="btn btn-primary submit-btn"
            [disabled]="submitting"
            data-testid="signup-submit-btn"
          >
            {{ submitting ? 'Creating account...' : 'Sign Up' }}
          </button>
        </form>

        <p class="auth-switch">
          Already have an account?
          <a routerLink="/login" data-testid="goto-login-link">Log in</a>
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
export class SignupComponent {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  fullName = '';
  email = '';
  password = '';
  submitting = false;
  errorMessage = '';

  goToDemo(kind: 'admin' | 'customer'): void {
    void this.router.navigate(['/login'], { queryParams: { demo: kind } });
  }

  submit(): void {
    if (!this.fullName.trim() || !this.email.trim() || this.password.length < 6) {
      this.errorMessage = 'Please complete all fields (password min 6 characters).';
      return;
    }

    this.submitting = true;
    this.errorMessage = '';

    this.authService
      .signup({
        fullName: this.fullName.trim(),
        email: this.email.trim(),
        password: this.password
      })
      .subscribe({
        next: () => {
          this.submitting = false;
          void this.router.navigate(['/menu']);
        },
        error: (err) => {
          this.submitting = false;
          this.errorMessage = err?.error?.message || 'Unable to create account right now.';
        }
      });
  }
}
