# TiffinGrid — Full-Stack Homestyle Tiffin & Kitchen Dispatch Platform

Production-style meal ordering, live kitchen dispatch, recurring subscription, and test-mode payment platform built with **Spring Boot 3**, **MongoDB**, **Angular 21 (standalone, zoneless)**, **Server-Sent Events (SSE)**, **Docker Compose**, and **Playwright E2E**.

---

## Core Features

- **Stateless JWT Auth & RBAC**: BCrypt password hashing, `jjwt 0.12.6` HS-signed tokens carrying `email` and `role` (`CUSTOMER` / `KITCHEN_ADMIN`), Angular `jwtInterceptor`, `authGuard`, and `adminGuard`.
- **Server-Side Price Locking**: `POST /api/orders` always fetches live `Dish` prices from MongoDB, locks `unitPrice` onto each embedded `OrderedDishLine`, and computes `grandTotal` server-side so client payloads cannot spoof prices.
- **Optimistic Inventory Control**: `Dish` documents carry `@Version Long version` and `int dailyStock` (seeded to `25`). Checkouts validate availability and reserve stock across all line items before saving. Insufficient stock (`InsufficientStockException`) or concurrent writes (`OptimisticLockingFailureException`) return clean `409 Conflict` responses via `GlobalExceptionHandler`.
- **Test-Mode Payment Checkout & Automatic Stock Release**:
  - New orders start in `PENDING_PAYMENT` (reserving `dailyStock` immediately) and generate a test-mode payment intent via `POST /api/payments/create-intent`.
  - `POST /api/payments/webhook` validates `X-Webhook-Secret` using constant-time comparison (`MessageDigest.isEqual`) and is idempotent against duplicate deliveries.
  - `PAYMENT_SUCCEEDED` promotes the order to `RECEIVED` and emits `ORDER_CREATED` to the Kitchen Admin SSE stream.
  - `PAYMENT_FAILED` transitions the order to `PAYMENT_FAILED`, automatically restores reserved `dailyStock` to each `Dish`, and notifies the customer live via SSE.
  - Angular includes a **Test Checkout Modal** with one-click **Simulate Successful Payment** and **Simulate Declined Card** buttons (calling the authenticated `POST /api/payments/simulate` helper so the webhook secret is never exposed to the browser).
- **Real-Time Live Order Tracking (SSE)**: `OrderEventPublisher` manages thread-safe `SseEmitter` registries per customer email and an admin broadcast stream (`/api/orders/stream` and `/api/admin/orders/stream`). Query-parameter JWT auth (`?token=...`) is restricted strictly to the two SSE endpoints. Both `MyOrdersComponent` and `KitchenAdminComponent` subscribe with `NgZone` + `ChangeDetectorRef` and cleanly close `EventSource` in `ngOnDestroy`.
- **Recurring Weekly Tiffin Subscriptions & `@Scheduled` Daily Batch**:
  - Customers subscribe to `WEEKLY_5_DAYS` (Mon–Fri) or `WEEKLY_7_DAYS` (Mon–Sun) plans for `LUNCH` or `DINNER`, skip individual dates (one-click **Skip Tomorrow**), and pause/resume/cancel plans at `/subscriptions`.
  - `DailyKitchenScheduler` runs `@Scheduled(cron = "0 0 6 * * *")` (plus manual `POST /api/admin/kitchen/run-daily-batch` demo button in Kitchen Admin) to reset all available dishes back to `dailyStock = 25` and auto-generate `RECEIVED` `FoodOrder` records for eligible active subscriptions (excluding `skippedDates` and weekends for `WEEKLY_5_DAYS`).
- **MongoDB Aggregation Analytics**: `AnalyticsService` uses Spring Data `MongoTemplate` aggregation pipelines (with `$toDecimal` for string-encoded `BigDecimal` compatibility) to compute total revenue (excluding `CANCELLED`, `PENDING_PAYMENT`, and `PAYMENT_FAILED`), total orders, active kitchen orders, and top-selling dishes rendered as 4 KPI cards on `/admin`.

---

## Architecture

```text
                        ┌────────────────────────────────────┐
                        │     Angular 21 SPA (port 4200)     │
                        │  Menu · Cart/Pay · Orders · Plans  │
                        │   Kitchen Admin (KPIs + Dispatch)  │
                        └─────────┬──────────────▲───────────┘
                     REST + JWT   │              │  SSE Streams
                     (Nginx /api) │              │  (unbuffered)
                        ┌─────────▼──────────────┴───────────┐
                        │   Spring Boot 3.5.16 (port 8080)   │
                        │  Security + JWT · @Scheduled Batch │
                        │  Order/Payment State · SSE Broker  │
                        │  MongoTemplate Aggregation KPIs    │
                        └─────────┬────────────────▲─────────┘
                                  │                │
                         ┌────────▼──────┐  ┌──────┴────────────┐
                         │ MongoDB 7.0   │  │ Payment Webhook   │
                         │ accounts      │  │ X-Webhook-Secret  │
                         │ dishes (@Ver) │  └───────────────────┘
                         │ food_orders   │
                         │ subscriptions │
                         └───────────────┘
```

### Project Layout

```text
Springboot/
├── docker-compose.yml        # mongodb, backend, and frontend (Nginx)
├── backend/
│   ├── Dockerfile
│   ├── src/main/java/com/tiffingrid/
│   │   ├── config/           # DataSeeder (admin, customer, 6 dishes, dailyStock=25)
│   │   ├── controller/       # Auth, Dish, FoodOrder, AdminOrderStream, Analytics,
│   │   │                     # Subscription, AdminKitchenBatch, Payment controllers
│   │   ├── dto/              # Request/response DTOs, OrderEvent, AnalyticsResponse, PaymentIntentResponse
│   │   ├── exception/        # InsufficientStockException, GlobalExceptionHandler
│   │   ├── model/            # Account, Dish (@Version + dailyStock), FoodOrder, TiffinSubscription
│   │   ├── repository/       # Spring Data MongoDB repositories
│   │   ├── security/         # JwtTokenProvider, JwtAuthenticationFilter, AccountDetailsService, SecurityConfig
│   │   └── service/          # Auth, Dish, FoodOrder, OrderEventPublisher, Analytics,
│   │                         # Subscription, DailyKitchenScheduler, Payment services
│   └── src/test/java/com/tiffingrid/
│       ├── FoodOrderServiceTest.java     # Pricing, stock decrement, optimistic lock, PENDING_PAYMENT
│       ├── SubscriptionServiceTest.java  # Daily stock reset, skipped dates, weekend exclusion, ownership
│       ├── PaymentServiceTest.java       # Webhook auth, idempotency, success SSE, failed stock rollback
│       └── OrderFlowIT.java              # @SpringBootTest + Testcontainers MongoDB + MockMvc
├── frontend/
│   ├── Dockerfile
│   ├── nginx.conf            # SPA fallback + unbuffered SSE proxy routes
│   └── src/app/
│       ├── core/             # api.config, models, Auth/Dish/OrderState/Analytics/Subscription services,
│       │                     # jwtInterceptor, authGuard, adminGuard
│       ├── shared/components/navbar/
│       └── features/         # login, signup, menu, cart (+ test payment modal), orders (SSE),
│                             # subscriptions, admin (KPIs + SSE queue + batch trigger + inventory)
└── e2e/
    └── tests/tiffingrid-flow.spec.ts     # Playwright full-stack browser tests
```

---

## MongoDB Collections

Database: `mongodb://localhost:27017/tiffingrid`

| Collection | Model | Key Fields |
|---|---|---|
| `accounts` | `Account` | `id`, unique indexed `email`, `password` (BCrypt), `fullName`, `role` (`CUSTOMER` \| `KITCHEN_ADMIN`), `createdAt` |
| `dishes` | `Dish` | `id`, `title`, `summary`, `unitPrice`, `cuisineCategory`, `prepMinutes`, `dietaryTags[]`, `isAvailable`, `dailyStock`, `version` (`@Version`) |
| `food_orders` | `FoodOrder` | `id`, `customerId`, `customerEmail`, `items[]` (`dishId`, `dishTitle`, `lockedPrice`, `qty`, `spiceNote`), `grandTotal`, `orderStage` (`PENDING_PAYMENT` \| `RECEIVED` \| `IN_KITCHEN` \| `DISPATCHED` \| `COMPLETED` \| `CANCELLED` \| `PAYMENT_FAILED`), `paymentReference`, `paymentStatus`, `dropAddress`, `placedAt` |
| `subscriptions` | `TiffinSubscription` | `id`, `customerId`, `customerEmail`, `planType` (`WEEKLY_5_DAYS` \| `WEEKLY_7_DAYS`), `mealSlot` (`LUNCH` \| `DINNER`), `preferredDishIds[]`, `skippedDates[]`, `deliveryAddress`, `status` (`ACTIVE` \| `PAUSED` \| `CANCELLED`), `startDate`, `createdAt` |

### Seeded Demo Accounts (`DataSeeder`)
Seeded automatically when `accounts` is empty:
- **Kitchen Admin**: `admin@tiffingrid.io` / `Admin@123` (`KITCHEN_ADMIN`)
- **Customer**: `customer@tiffingrid.io` / `Cust@123` (`CUSTOMER`)
- **Sample Menu**: 6 `Dish` documents across North Indian, South Indian, Biryani, Coastal, and Bowls (`dailyStock: 25` each)

---

## REST API Endpoints

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/api/auth/signup` | Public | Register a `CUSTOMER` account and return JWT |
| `POST` | `/api/auth/login` | Public | Authenticate and return JWT |
| `GET` | `/api/dishes` | Public | List available dishes (with `dailyStock`) |
| `GET` | `/api/dishes/{id}` | Public | Fetch single dish |
| `GET` | `/api/dishes/all` | `KITCHEN_ADMIN` | List all dishes (including hidden) |
| `POST` / `PUT` / `DELETE` | `/api/dishes` (`/{id}`) | `KITCHEN_ADMIN` | Dish inventory CRUD |
| `POST` | `/api/orders` | Authenticated | Reserve stock & create `PENDING_PAYMENT` order using live DB prices |
| `GET` | `/api/orders/mine` | Authenticated | Current customer's order history |
| `GET` | `/api/orders/stream` | Authenticated (JWT header or `?token=`) | Customer SSE live order stream |
| `GET` | `/api/orders/all` | `KITCHEN_ADMIN` | All orders across customers |
| `PATCH` | `/api/orders/{id}/stage` | `KITCHEN_ADMIN` | Update order stage & emit `STAGE_UPDATED` SSE |
| `GET` | `/api/admin/orders/stream` | `KITCHEN_ADMIN` (JWT header or `?token=`) | Admin SSE live queue stream |
| `GET` | `/api/admin/analytics` | `KITCHEN_ADMIN` | Revenue, total orders, active orders & top-selling dishes |
| `POST` | `/api/admin/kitchen/run-daily-batch` | `KITCHEN_ADMIN` | Manually trigger daily stock reset & subscription order batch |
| `POST` | `/api/payments/create-intent` | Authenticated | Generate test-mode `orderPaymentId` & `clientSecret` |
| `POST` | `/api/payments/simulate` | Authenticated (owner) | Test-mode checkout modal confirmation (`PAYMENT_SUCCEEDED` / `PAYMENT_FAILED`) |
| `POST` | `/api/payments/webhook` | `X-Webhook-Secret` header | Idempotent provider webhook updating stage & restoring stock on failure |
| `POST` | `/api/subscriptions` | Authenticated | Subscribe to a weekly tiffin plan |
| `GET` | `/api/subscriptions/mine` | Authenticated | View customer's plans |
| `PATCH` | `/api/subscriptions/{id}/skip-date` | Authenticated (owner) | Skip a `LocalDate` delivery |
| `PATCH` | `/api/subscriptions/{id}/status` | Authenticated (owner) | Pause, resume, or cancel a plan |

---

## Running Locally & with Docker

### Docker Compose (Recommended)
```powershell
docker compose up --build
```
- Frontend: `http://localhost:4200` (Nginx with SPA fallback + unbuffered SSE proxy)
- Backend: `http://localhost:8080`
- MongoDB: `mongodb://localhost:27017/tiffingrid`

### Without Docker
```powershell
# Backend (requires MongoDB on localhost:27017)
cd backend
mvn spring-boot:run

# Frontend
cd frontend
npm start
```

---

## Test Commands

```powershell
# Backend unit tests (FoodOrderServiceTest, SubscriptionServiceTest, PaymentServiceTest)
cd backend
mvn test

# Backend Testcontainers integration tests (requires Docker)
cd backend
mvn -Dtest=OrderFlowIT test

# Frontend production build check
cd frontend
npx ng build

# Playwright E2E tests (requires MongoDB + backend :8080 + frontend :4200)
cd e2e
npx playwright test
```

---

## Resume-Ready Project Highlights

- Architected a full-stack **Spring Boot 3 + MongoDB + Angular 21** meal ordering and dispatch platform featuring stateless **JWT RBAC**, **server-side price locking**, and **Docker Compose** orchestration with Nginx unbuffered SSE proxying.
- Implemented **optimistic concurrency control** (`@Version`) on daily dish stock with `409 Conflict` handling, paired with a **test-mode payment intent & idempotent webhook flow** that automatically restores reserved inventory on payment failure.
- Engineered **real-time live order tracking** using **Server-Sent Events (`SseEmitter`)** with query-param JWT auth scoped strictly to stream routes and `NgZone`-synchronized Angular UI updates.
- Built **recurring weekly tiffin subscriptions** (`WEEKLY_5_DAYS` / `WEEKLY_7_DAYS`) driven by a `@Scheduled` daily batch job that resets inventory and dispatches eligible orders while honoring skipped dates and weekends.
- Created a **MongoDB aggregation analytics API** (`MongoTemplate` with `$toDecimal`) powering live admin KPI cards, backed by **JUnit 5/Mockito**, **Testcontainers (`MongoDBContainer` + `MockMvc`)**, and **Playwright E2E** suites.
