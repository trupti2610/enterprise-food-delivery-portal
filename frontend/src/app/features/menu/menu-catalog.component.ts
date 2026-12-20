import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { Dish } from '../../core/models/dish.model';
import { DishService } from '../../core/services/dish.service';
import { OrderStateService } from '../../core/services/order-state.service';

@Component({
  selector: 'app-menu-catalog',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <section class="page-container">
      <div class="page-header">
        <div>
          <h1>Daily Tiffin Menu</h1>
          <p>Freshly cooked homestyle meals with customizable spice notes.</p>
        </div>
        <div class="search-wrap">
          <input
            type="search"
            class="input"
            [(ngModel)]="searchQuery"
            placeholder="Search dishes or dietary tags..."
            data-testid="menu-search-input"
          />
        </div>
      </div>

      @if (categories.length > 0) {
        <div class="filter-row" role="tablist" aria-label="Filter by cuisine category">
          <button
            type="button"
            class="filter-chip"
            [class.active]="selectedCategory === 'ALL'"
            data-testid="category-filter-all"
            (click)="selectedCategory = 'ALL'"
          >
            All ({{ dishes.length }})
          </button>
          @for (cat of categories; track cat) {
            <button
              type="button"
              class="filter-chip"
              [class.active]="selectedCategory === cat"
              [attr.data-testid]="'category-filter-' + slugify(cat)"
              (click)="selectedCategory = cat"
            >
              {{ cat }}
            </button>
          }
        </div>
      }

      @if (loading) {
        <div class="card empty-state" data-testid="menu-loading">
          Loading today's dishes...
        </div>
      } @else if (errorMessage) {
        <div class="alert alert-error" data-testid="menu-error-banner">
          {{ errorMessage }}
        </div>
      } @else if (filteredDishes.length === 0) {
        <div class="card empty-state" data-testid="menu-empty">
          <h3>No matching dishes</h3>
          <p>Try clearing your search or selecting a different category.</p>
        </div>
      } @else {
        <div class="dish-grid">
          @for (dish of filteredDishes; track dish.id) {
            <article class="card dish-card" [attr.data-testid]="'dish-card-' + dish.id">
              <div class="dish-top">
                <span class="badge badge-accent">{{ dish.cuisineCategory }}</span>
                <div class="dish-meta-right">
                  @if (dish.dailyStock !== undefined) {
                    <span
                      class="badge"
                      [class.badge-neutral]="dish.dailyStock > 5"
                      [class.badge-warning]="dish.dailyStock > 0 && dish.dailyStock <= 5"
                      [class.badge-danger]="dish.dailyStock === 0"
                      [attr.data-testid]="'dish-stock-' + dish.id"
                    >
                      {{ dish.dailyStock === 0 ? 'Sold out' : dish.dailyStock + ' left' }}
                    </span>
                  }
                  <span class="prep-time" data-testid="dish-prep-time">
                    {{ dish.prepMinutes }} min
                  </span>
                </div>
              </div>

              <div class="dish-body">
                <div class="dish-title-row">
                  <h2>{{ dish.title }}</h2>
                  <span class="price" [attr.data-testid]="'dish-price-' + dish.id">
                    \${{ dish.unitPrice | number: '1.2-2' }}
                  </span>
                </div>
                <p class="summary">{{ dish.summary }}</p>

                @if (dish.dietaryTags.length > 0) {
                  <div class="tag-row">
                    @for (tag of dish.dietaryTags; track tag) {
                      <span
                        class="badge badge-success"
                        [attr.data-testid]="'dish-tag-' + slugify(tag)"
                      >
                        {{ tag }}
                      </span>
                    }
                  </div>
                }
              </div>

              <div class="dish-actions">
                <input
                  type="text"
                  class="input spice-input"
                  [(ngModel)]="spiceNotes[dish.id]"
                  placeholder="Spice note (e.g. mild, extra spicy)"
                  [attr.data-testid]="'spice-note-input-' + dish.id"
                />
                <button
                  type="button"
                  class="btn btn-primary"
                  [disabled]="dish.dailyStock === 0"
                  [attr.data-testid]="'add-to-cart-btn-' + dish.id"
                  (click)="addToCart(dish)"
                >
                  {{ dish.dailyStock === 0 ? 'Sold Out' : 'Add to Cart' }}
                </button>
              </div>

              @if (recentlyAddedId === dish.id) {
                <div
                  class="added-note"
                  [attr.data-testid]="'added-feedback-' + dish.id"
                >
                  Added to cart!
                </div>
              }
            </article>
          }
        </div>
      }
    </section>
  `,
  styles: [`
    .search-wrap {
      width: min(320px, 100%);
    }

    .filter-row {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin-bottom: 1.5rem;
    }

    .filter-chip {
      padding: 0.42rem 0.9rem;
      border-radius: 999px;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text-muted);
      font-size: 0.85rem;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s ease;
    }

    .filter-chip:hover {
      border-color: var(--accent);
      color: var(--accent);
    }

    .filter-chip.active {
      background: var(--accent);
      border-color: var(--accent);
      color: #fff;
    }

    .dish-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
      gap: 1.2rem;
    }

    .dish-card {
      padding: 1.25rem;
      display: flex;
      flex-direction: column;
      gap: 0.9rem;
      transition: transform 0.15s ease, box-shadow 0.15s ease;
    }

    .dish-card:hover {
      transform: translateY(-2px);
      box-shadow: var(--shadow-lg);
    }

    .dish-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
    }

    .dish-meta-right {
      display: flex;
      align-items: center;
      gap: 0.4rem;
    }

    .prep-time {
      font-size: 0.82rem;
      font-weight: 600;
      color: var(--text-muted);
    }

    .dish-body {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 0.55rem;
    }

    .dish-title-row {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.75rem;
    }

    .dish-title-row h2 {
      margin: 0;
      font-size: 1.12rem;
      line-height: 1.3;
    }

    .price {
      font-size: 1.1rem;
      font-weight: 700;
      color: var(--accent);
      white-space: nowrap;
    }

    .summary {
      margin: 0;
      font-size: 0.9rem;
      color: var(--text-muted);
    }

    .tag-row {
      display: flex;
      flex-wrap: wrap;
      gap: 0.35rem;
      margin-top: 0.25rem;
    }

    .dish-actions {
      display: flex;
      flex-direction: column;
      gap: 0.55rem;
      padding-top: 0.65rem;
      border-top: 1px solid var(--surface-muted);
    }

    .spice-input {
      font-size: 0.86rem;
      padding: 0.5rem 0.7rem;
    }

    .added-note {
      font-size: 0.82rem;
      font-weight: 600;
      color: var(--success);
      text-align: center;
    }
  `]
})
export class MenuCatalogComponent implements OnInit {
  private readonly dishService = inject(DishService);
  private readonly orderState = inject(OrderStateService);
  private readonly cdr = inject(ChangeDetectorRef);

  dishes: Dish[] = [];
  selectedCategory = 'ALL';
  searchQuery = '';
  loading = true;
  errorMessage = '';
  spiceNotes: Record<string, string> = {};
  recentlyAddedId: string | null = null;
  private feedbackTimer?: ReturnType<typeof setTimeout>;

  ngOnInit(): void {
    this.dishService
      .getAvailableDishes()
      .pipe(
        finalize(() => {
          this.loading = false;
          this.cdr.detectChanges();
        })
      )
      .subscribe({
        next: (list) => {
          this.dishes = Array.isArray(list) ? list : [];
          this.loading = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.errorMessage = err?.error?.message || 'Unable to load menu right now.';
          this.loading = false;
          this.cdr.detectChanges();
        }
      });
  }

  get categories(): string[] {
    return Array.from(new Set(this.dishes.map((d) => d.cuisineCategory))).sort();
  }

  get filteredDishes(): Dish[] {
    const query = this.searchQuery.trim().toLowerCase();
    return this.dishes.filter((dish) => {
      const catMatch =
        this.selectedCategory === 'ALL' || dish.cuisineCategory === this.selectedCategory;
      if (!catMatch) {
        return false;
      }
      if (!query) {
        return true;
      }
      const inTitle = dish.title.toLowerCase().includes(query);
      const inSummary = dish.summary.toLowerCase().includes(query);
      const inCategory = dish.cuisineCategory.toLowerCase().includes(query);
      const inTags = dish.dietaryTags.some((t) => t.toLowerCase().includes(query));
      return inTitle || inSummary || inCategory || inTags;
    });
  }

  addToCart(dish: Dish): void {
    const note = this.spiceNotes[dish.id]?.trim() || undefined;
    this.orderState.addItem(dish, 1, note);
    this.spiceNotes[dish.id] = '';
    this.recentlyAddedId = dish.id;
    if (this.feedbackTimer) {
      clearTimeout(this.feedbackTimer);
    }
    this.feedbackTimer = setTimeout(() => {
      this.recentlyAddedId = null;
      this.cdr.detectChanges();
    }, 1800);
  }

  slugify(value: string): string {
    return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
  }
}
