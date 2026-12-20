export type PlanType = 'WEEKLY_5_DAYS' | 'WEEKLY_7_DAYS';
export type MealSlot = 'LUNCH' | 'DINNER';
export type SubscriptionStatus = 'ACTIVE' | 'PAUSED' | 'CANCELLED';

export interface TiffinSubscription {
  id: string;
  customerId: string;
  customerEmail: string;
  planType: PlanType;
  mealSlot: MealSlot;
  preferredDishIds: string[];
  skippedDates: string[];
  deliveryAddress: string;
  status: SubscriptionStatus;
  startDate: string;
  createdAt?: string;
}

export interface CreateSubscriptionRequest {
  planType: PlanType;
  mealSlot: MealSlot;
  preferredDishIds: string[];
  deliveryAddress: string;
  startDate?: string;
}

export interface DailyBatchResult {
  runDate: string;
  dishesStockReset: number;
  subscriptionsEvaluated: number;
  ordersGenerated: number;
  skippedCount: number;
}
