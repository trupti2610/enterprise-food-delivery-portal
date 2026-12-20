export interface Dish {
  id: string;
  title: string;
  summary: string;
  unitPrice: number;
  cuisineCategory: string;
  prepMinutes: number;
  dietaryTags: string[];
  isAvailable: boolean;
  dailyStock?: number;
}

export interface DishRequest {
  title: string;
  summary: string;
  unitPrice: number;
  cuisineCategory: string;
  prepMinutes: number;
  dietaryTags?: string[];
  isAvailable?: boolean;
  dailyStock?: number;
}
