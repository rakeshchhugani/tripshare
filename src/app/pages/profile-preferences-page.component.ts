import { CommonModule, Location } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PublicUser, User } from '../models';
import { ApiService } from '../services/api.service';
import { AuthService } from '../services/auth.service';

type PrefsProfile = Pick<User & PublicUser, 'languages' | 'interests' | 'vehicleInfo'>;

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <section class="container section">
      <div class="page-head">
        <button type="button" class="back-btn" (click)="goBack()">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
        </button>
        <h1>Travel Preferences</h1>
      </div>

      <div class="loading-card" *ngIf="loading()">Loading…</div>

      <ng-container *ngIf="!loading() && profile() as p">
        <div class="card">
          <div class="card-head">
            <h2>Interests</h2>
            <a routerLink="/auth" *ngIf="isOwnProfile">Edit</a>
          </div>
          <div class="chip-row" *ngIf="(p.interests ?? []).length > 0; else noInterests">
            <span class="chip" *ngFor="let i of p.interests">{{ i }}</span>
          </div>
          <ng-template #noInterests><p class="empty-hint">No interests added yet.</p></ng-template>
        </div>

        <div class="card">
          <div class="card-head">
            <h2>Languages</h2>
            <a routerLink="/auth" *ngIf="isOwnProfile">Edit</a>
          </div>
          <div class="chip-row" *ngIf="(p.languages ?? []).length > 0; else noLang">
            <span class="chip" *ngFor="let l of p.languages">{{ l }}</span>
          </div>
          <ng-template #noLang><p class="empty-hint">No languages added yet.</p></ng-template>
        </div>
      </ng-container>
    </section>
  `,
  styles: [`
    .section { padding: 20px 16px 60px; max-width: 640px; margin: 0 auto; }
    .page-head { display: flex; align-items: center; gap: 14px; margin-bottom: 20px; }
    .back-btn { width: 36px; height: 36px; border-radius: 50%; border: 1px solid var(--line); background: #fff; display: flex; align-items: center; justify-content: center; cursor: pointer; color: var(--ink); flex-shrink: 0; }
    .page-head h1 { margin: 0; font-size: 19px; font-weight: 900; color: var(--ink); }
    .loading-card { padding: 40px; text-align: center; color: var(--body); }
    .card { background: #fff; border: 1px solid var(--line); border-radius: 18px; padding: 18px 20px; margin-bottom: 14px; }
    .card-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
    .card-head h2 { margin: 0; font-size: 15px; font-weight: 800; color: var(--ink); }
    .card-head a { font-size: 12.5px; font-weight: 700; color: var(--blue); text-decoration: none; }
    .empty-hint { margin: 0; color: #94a3b8; font-size: 13px; font-style: italic; }
    .chip-row { display: flex; flex-wrap: wrap; gap: 8px; }
    .chip { padding: 5px 12px; border-radius: 999px; background: #f4f7fb; color: var(--ink); font-size: 12.5px; font-weight: 700; }
  `]
})
export class ProfilePreferencesPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly location = inject(Location);
  private readonly api = inject(ApiService);
  readonly auth = inject(AuthService);

  readonly isOwnProfile = !this.route.snapshot.paramMap.get('id');
  private readonly publicProfile = signal<PublicUser | null>(null);
  readonly loading = signal(this.isOwnProfile ? false : true);

  readonly profile = computed<PrefsProfile | null>(() => this.isOwnProfile ? this.auth.user() : this.publicProfile());

  constructor() {
    if (!this.isOwnProfile) {
      const id = this.route.snapshot.paramMap.get('id')!;
      this.api.getUser(id).subscribe({
        next: (p) => { this.publicProfile.set(p); this.loading.set(false); },
        error: () => this.loading.set(false)
      });
    }
  }

  goBack(): void {
    history.length > 1 ? this.location.back() : this.location.go(this.isOwnProfile ? '/me' : '/discover');
  }
}
