export interface TopSellingDish {
  dishId: string;
  dishTitle: string;
  totalQty: number;
  revenue: number;
}

export interface AnalyticsResponse {
  totalRevenue: number;
  totalOrders: number;
  activeKitchenOrders: number;
  topSellingDishes: TopSellingDish[];
}
