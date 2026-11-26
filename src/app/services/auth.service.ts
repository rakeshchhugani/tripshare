import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { tap } from 'rxjs';
import { AuthResponse, User } from '../models';
import { ApiService } from './api.service';

const TOKEN_KEY = 'coroute_token';
const USER_KEY = 'coroute_user';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  readonly token = signal<string | null>(this.isBrowser ? localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) : null);
  readonly user = signal<User | null>(this.readUser());
  readonly isAuthenticated = computed(() => !!this.token() && !!this.user());
  readonly isEmailVerified = computed(() => this.user()?.emailVerified !== false);
  /** Accounts created via Google have no phone/city until /complete-profile is filled in. */
  readonly needsProfile = computed(() => { const u = this.user(); return !!u && (!u.phone || !u.city); });
  readonly isHost = computed(() => {
    const role = this.user()?.role;
    return role === 'host' || role === 'both';
  });

  login(payload: { email: string; password: string }, remember = true) {
    return this.api.login(payload).pipe(tap((response) => this.persistSession(response, remember)));
  }

  register(payload: { name: string; email: string; phone: string; city: string; password: string; role?: string; gender?: string }) {
    return this.api.register(payload).pipe(tap((response) => this.persistSession(response)));
  }

  loginWithGoogle(idToken: string) {
    return this.api.loginWithGoogle(idToken).pipe(tap((response) => this.persistSession(response)));
  }

  updateUser(user: User) {
    this.user.set(user);
    if (this.isBrowser) localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  loadMe() {
    if (!this.token()) return;
    this.api.me().subscribe({
      next: (user) => {
        this.user.set(user);
        if (this.isBrowser) localStorage.setItem(USER_KEY, JSON.stringify(user));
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
    if (!this.isBrowser) return;
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
  }

  private persistSession(response: AuthResponse, remember = true) {
    this.token.set(response.token);
    this.user.set(response.user);
    if (!this.isBrowser) return;
    // "Remember me" off -> session storage only, cleared when the browser/tab closes
    const storage = remember ? localStorage : sessionStorage;
    storage.setItem(TOKEN_KEY, response.token);
    storage.setItem(USER_KEY, JSON.stringify(response.user));
  }

  private readUser(): User | null {
    if (!this.isBrowser) return null;
    const raw = localStorage.getItem(USER_KEY) || sessionStorage.getItem(USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as User;
    } catch {
      return null;
    }
  }
}
