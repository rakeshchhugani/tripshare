import { Injectable, computed, inject, signal } from '@angular/core';
import { tap } from 'rxjs';
import { AuthResponse, User } from '../models';
import { ApiService } from './api.service';

const TOKEN_KEY = 'tripshare_token';
const USER_KEY = 'tripshare_user';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiService);
  readonly token = signal<string | null>(localStorage.getItem(TOKEN_KEY));
  readonly user = signal<User | null>(this.readUser());
  readonly isAuthenticated = computed(() => !!this.token() && !!this.user());
  readonly isEmailVerified = computed(() => this.user()?.emailVerified !== false);
  readonly isHost = computed(() => {
    const role = this.user()?.role;
    return role === 'host' || role === 'both';
  });

  login(payload: { email: string; password: string }) {
    return this.api.login(payload).pipe(tap((response) => this.persistSession(response)));
  }

  register(payload: { name: string; email: string; phone: string; city: string; password: string; role?: string; gender?: string }) {
    return this.api.register(payload).pipe(tap((response) => this.persistSession(response)));
  }

  updateUser(user: User) {
    this.user.set(user);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  loadMe() {
    if (!this.token()) return;
    this.api.me().subscribe({
      next: (user) => {
        this.user.set(user);
        localStorage.setItem(USER_KEY, JSON.stringify(user));
      },
      error: () => this.clearSession()
    });
  }

  logout() {
    return this.api.logout().pipe(tap(() => this.clearSession()));
  }

  clearSession() {
    this.token.set(null);
    this.user.set(null);
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  private persistSession(response: AuthResponse) {
    this.token.set(response.token);
    this.user.set(response.user);
    localStorage.setItem(TOKEN_KEY, response.token);
    localStorage.setItem(USER_KEY, JSON.stringify(response.user));
  }

  private readUser(): User | null {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as User;
    } catch {
      return null;
    }
  }
}
