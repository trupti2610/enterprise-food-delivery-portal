import { Dish } from './dish.model';

export type OrderStage =
  | 'PENDING_PAYMENT'
  | 'RECEIVED'
  | 'IN_KITCHEN'
  | 'DISPATCHED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'PAYMENT_FAILED';

export interface OrderedDishLine {
  dishId: string;
  dishTitle: string;
  lockedPrice: number;
  qty: number;
  spiceNote?: string;
}

export interface FoodOrder {
  id: string;
  customerId: string;
  customerEmail: string;
  items: OrderedDishLine[];
  grandTotal: number;
  orderStage: OrderStage;
  paymentReference?: string;
  paymentStatus?: string;
  dropAddress: string;
  placedAt: string;
}

export interface CartItem {
  dish: Dish;
  qty: number;
  spiceNote?: string;
}

export interface PlaceOrderRequest {
  items: {
    dishId: string;
    qty: number;
    spiceNote?: string;
  }[];
  dropAddress: string;
}

export interface UpdateOrderStageRequest {
  orderStage: OrderStage;
}

export type OrderEventType = 'ORDER_CREATED' | 'STAGE_UPDATED';

export interface OrderEvent {
  eventType: OrderEventType;
  order: FoodOrder;
  timestamp: string;
}

export type PaymentEventType = 'PAYMENT_SUCCEEDED' | 'PAYMENT_FAILED';

export interface PaymentIntentResponse {
  orderId: string;
  orderPaymentId: string;
  clientSecret: string;
  amount: number;
  currency: string;
  paymentStatus: string;
}
