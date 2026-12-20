import { Routes } from '@angular/router';
import { adminGuard } from './core/guards/admin.guard';
import { authGuard } from './core/guards/auth.guard';
import { KitchenAdminComponent } from './features/admin/kitchen-admin.component';
import { LoginComponent } from './features/auth/login/login.component';
import { SignupComponent } from './features/auth/signup/signup.component';
import { CartCheckoutComponent } from './features/cart/cart-checkout.component';
import { MenuCatalogComponent } from './features/menu/menu-catalog.component';
import { MyOrdersComponent } from './features/orders/my-orders.component';
import { SubscriptionsComponent } from './features/subscriptions/subscriptions.component';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'menu' },
  { path: 'menu', component: MenuCatalogComponent },
  { path: 'login', component: LoginComponent },
  { path: 'signup', component: SignupComponent },
  { path: 'cart', component: CartCheckoutComponent },
  {
    path: 'orders',
    component: MyOrdersComponent,
    canActivate: [authGuard]
  },
  {
    path: 'subscriptions',
    component: SubscriptionsComponent,
    canActivate: [authGuard]
  },
  {
    path: 'admin',
    component: KitchenAdminComponent,
    canActivate: [authGuard, adminGuard]
  },
  { path: '**', redirectTo: 'menu' }
];
