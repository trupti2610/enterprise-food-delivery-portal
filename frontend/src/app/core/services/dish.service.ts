import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';
import { Dish, DishRequest } from '../models/dish.model';

@Injectable({
  providedIn: 'root'
})
export class DishService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${API_BASE_URL}/dishes`;

  getAvailableDishes(): Observable<Dish[]> {
    return this.http.get<Dish[]>(this.baseUrl);
  }

  getAllDishes(): Observable<Dish[]> {
    return this.http.get<Dish[]>(`${this.baseUrl}/all`);
  }

  getDishById(dishId: string): Observable<Dish> {
    return this.http.get<Dish>(`${this.baseUrl}/${dishId}`);
  }

  createDish(payload: DishRequest): Observable<Dish> {
    return this.http.post<Dish>(this.baseUrl, payload);
  }

  updateDish(dishId: string, payload: DishRequest): Observable<Dish> {
    return this.http.put<Dish>(`${this.baseUrl}/${dishId}`, payload);
  }

  deleteDish(dishId: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${dishId}`);
  }
}
