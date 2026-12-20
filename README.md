# TiffinGrid

Full-stack homestyle tiffin ordering and live kitchen dispatch platform built with **Spring Boot 3**, **MongoDB**, **Angular 21 (standalone, zoneless)**, **Docker Compose**, and **Playwright E2E**.

## Architecture

```text
Springboot/
├── docker-compose.yml        # Orchestrates mongodb, backend, and frontend
├── backend/                  # Spring Boot 3.5.16 (Java 17, Maven) REST API
│   ├── Dockerfile
│   ├── src/main/java/com/tiffingrid/
│   │   ├── config/           # DataSeeder (default accounts, 6 dishes, dailyStock=25)
│   │   ├── controller/       # AuthController, DishController, FoodOrderController, AnalyticsController
│   │   ├── dto/              # Request/response DTOs, AnalyticsResponse, ApiErrorResponse
│   │   ├── exception/        # InsufficientStockException, GlobalExceptionHandler (@RestControllerAdvice)
│   │   ├── model/            # Account, Dish (@Version + dailyStock), FoodOrder (OrderedDishLine)
│   │   ├── repository/       # Spring Data MongoDB repositories
│   │   ├── security/         # JwtTokenProvider, JwtAuthenticationFilter, AccountDetailsService, SecurityConfig
│   │   └── service/          # AuthService, DishService, FoodOrderService, AnalyticsService
│   └── src/test/java/com/tiffingrid/
│       ├── FoodOrderServiceTest.java   # JUnit 5 + Mockito unit tests (pricing, stock, optimistic lock)
│       └── OrderFlowIT.java            # @SpringBootTest + Testcontainers MongoDB + MockMvc
├── frontend/                 # Angular 21 standalone SPA (served on port 4200)
│   ├── Dockerfile
│   ├── nginx.conf
│   └── src/app/
│       ├── core/             # api.config, models, AuthService, DishService, OrderStateService, AnalyticsService, jwtInterceptor, authGuard, adminGuard
│       ├── shared/components/navbar/
│       └── features/         # login, signup, menu, cart, orders, admin (KPI cards + dispatch + inventory)
└── e2e/                      # Playwright full-stack browser tests
    └── tests/tiffingrid-flow.spec.ts
```

### Key Engineering Features
- **Stateless JWT & RBAC**: `jjwt 0.12.6` tokens carry `email` and `role` (`CUSTOMER` / `KITCHEN_ADMIN`). Public routes: `/api/auth/**` and `GET /api/dishes` (`GET /api/dishes/{id}`). Dish mutations, `GET /api/dishes/all`, `GET /api/orders/all`, `PATCH /api/orders/{id}/stage`, and `GET /api/admin/analytics` require `KITCHEN_ADMIN`.
- **Server-Side Price Locking**: `POST /api/orders` reads live `Dish` prices from MongoDB, locks `unitPrice` onto each embedded `OrderedDishLine`, and calculates `grandTotal` server-side so client prices cannot be spoofed.
- **Optimistic Inventory Control**: `Dish` carries `@Version Long version` and `int dailyStock` (seeded to `25`). During checkout, `FoodOrderService` validates `dailyStock >= requestedQty` across all items, decrements stock in memory, and saves dishes with `@Version` checking. Insufficient stock (`InsufficientStockException`) or concurrent modification (`OptimisticLockingFailureException`) returns `409 Conflict` from `GlobalExceptionHandler`.
- **MongoDB Aggregation Analytics**: `AnalyticsService` uses `MongoTemplate` aggregation pipelines (with `$toDecimal` so string-encoded `BigDecimal` fields aggregate accurately) to compute total revenue (excluding `CANCELLED`), total orders, active kitchen orders (`RECEIVED`, `IN_KITCHEN`, `DISPATCHED`), and top-selling dishes.
- **Zoneless Angular Change Detection**: Async HTTP state transitions in `MyOrdersComponent`, `MenuCatalogComponent`, and `KitchenAdminComponent` explicitly trigger `ChangeDetectorRef.detectChanges()` with `finalize()` so loading states always clear reliably.

## MongoDB Collections

Database: `mongodb://localhost:27017/tiffingrid`

| Collection | Model | Key Fields |
|---|---|---|
| `accounts` | `Account` | `id`, unique indexed `email`, `password` (BCrypt), `fullName`, `role` (`CUSTOMER` \| `KITCHEN_ADMIN`), `createdAt` (`@CreatedDate`) |
| `dishes` | `Dish` | `id`, `title`, `summary`, `unitPrice` (`BigDecimal`), `cuisineCategory`, `prepMinutes`, `dietaryTags` (`string[]`), `isAvailable`, `dailyStock`, `version` (`@Version`) |
| `food_orders` | `FoodOrder` | `id`, `customerId`, `customerEmail`, `items` (`OrderedDishLine[]`: `dishId`, `dishTitle`, `lockedPrice`, `qty`, `spiceNote`), `grandTotal`, `orderStage` (`RECEIVED` \| `IN_KITCHEN` \| `DISPATCHED` \| `COMPLETED` \| `CANCELLED`), `dropAddress`, `placedAt` (`@CreatedDate`) |

### Seeded Demo Accounts (`DataSeeder`)
Created automatically when the `accounts` collection is empty:
- **Kitchen Admin**: `admin@tiffingrid.io` / `Admin@123` (`KITCHEN_ADMIN`)
- **Customer**: `customer@tiffingrid.io` / `Cust@123` (`CUSTOMER`)
- **Sample Menu**: 6 `Dish` documents across North Indian, South Indian, Biryani, Coastal, and Bowls (`dailyStock: 25` each).

## REST API Endpoints

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/api/auth/signup` | Public | Register a `CUSTOMER` account and return a JWT |
| `POST` | `/api/auth/login` | Public | Authenticate and return a JWT |
| `GET` | `/api/dishes` | Public | List available dishes only (includes `dailyStock`) |
| `GET` | `/api/dishes/{id}` | Public | Fetch single dish |
| `GET` | `/api/dishes/all` | `KITCHEN_ADMIN` | List all dishes including hidden/unavailable |
| `POST` | `/api/dishes` | `KITCHEN_ADMIN` | Create a dish (defaults `dailyStock` to `25`) |
| `PUT` | `/api/dishes/{id}` | `KITCHEN_ADMIN` | Update a dish (including `isAvailable` and `dailyStock`) |
| `DELETE` | `/api/dishes/{id}` | `KITCHEN_ADMIN` | Delete a dish |
| `POST` | `/api/orders` | Authenticated | Place order with live DB prices and optimistic stock decrement (`409` on conflict/low stock) |
| `GET` | `/api/orders/mine` | Authenticated | Current user's order history (newest first) |
| `GET` | `/api/orders/all` | `KITCHEN_ADMIN` | All orders across customers |
| `PATCH` | `/api/orders/{id}/stage` | `KITCHEN_ADMIN` | Advance/update order stage |
| `GET` | `/api/admin/analytics` | `KITCHEN_ADMIN` | Kitchen KPIs: revenue, total orders, active orders, top-selling dishes |

## Running with Docker Compose

From the project root:
```powershell
docker compose up --build
```
Services started:
- **Frontend**: `http://localhost:4200` (Nginx serving the production Angular bundle)
- **Backend**: `http://localhost:8080`
- **MongoDB**: `mongodb://localhost:27017/tiffingrid`

Stop and remove containers (keeping MongoDB data volume):
```powershell
docker compose down
```

## Local Development (Without Docker)

### Backend (`http://localhost:8080`)
Requires MongoDB running at `mongodb://localhost:27017/tiffingrid`:
```powershell
cd backend
mvn spring-boot:run
```
Or using the workspace Maven wrapper:
```powershell
& "g:\javaPrograms\Java\Springboot\food-delivery-portal\mvnw.cmd" -f "g:\javaPrograms\Java\Springboot\backend\pom.xml" spring-boot:run
```

### Frontend (`http://localhost:4200`)
```powershell
cd frontend
npm start
```

## Running Tests

### Backend Unit Tests
```powershell
cd backend
mvn test
```
Or via wrapper:
```powershell
& "g:\javaPrograms\Java\Springboot\food-delivery-portal\mvnw.cmd" -f "g:\javaPrograms\Java\Springboot\backend\pom.xml" test
```

### Backend Integration Tests (requires Docker)
`OrderFlowIT` uses Testcontainers `MongoDBContainer("mongo:7.0")` and `MockMvc`:
```powershell
cd backend
mvn -Dtest=OrderFlowIT test
```

### Frontend Build Check
```powershell
cd frontend
npx ng build
```

### Playwright E2E Tests
With MongoDB, the backend (`:8080`), and the frontend (`:4200`) running:
```powershell
cd e2e
npx playwright test
```
Useful flags:
- `npx playwright test --headed` — run with a visible browser window
- `npx playwright show-report` — open the HTML test report
