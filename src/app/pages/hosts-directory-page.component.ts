import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, mediaBaseUrl } from '../services/api.service';
import { TopHost } from '../models';
import { DicebearPipe } from '../pipes/dicebear.pipe';
import { SeoService } from '../services/seo.service';

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <section class="container section">
      <div class="section-head">
        <h1>Meet our hosts</h1>
        <p>Verified, rated hosts who've actually run trips on CoRoute — pick a route, then pick a person you trust.</p>
      </div>

      <div class="hosts-grid" *ngIf="!loading()">
        <a class="th-card" *ngFor="let h of hosts()" [routerLink]="['/users', h.id]">
          <div class="th-photo">
            <img class="th-dicebear" [src]="avatarSrc(h.name, h.avatarUrl)" [alt]="h.name" />
            <div class="th-rating-badge" *ngIf="h.reviewCount > 0">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="#f59e0b"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
              {{ h.rating | number:'1.1-1' }}/5
            </div>
            <div class="th-new-badge" *ngIf="h.reviewCount === 0">New host</div>
          </div>
          <div class="th-info">
            <div class="th-name-row">
              <span class="th-name">{{ h.name }}</span>
              <span class="th-verified-dot" *ngIf="h.verified" title="Verified host">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><polyline points="20 6 9 17 4 12"/></svg>
              </span>
            </div>
            <div class="th-city" *ngIf="h.city">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
              {{ h.city }}
            </div>
            <div class="th-trips-line">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="#e56c0a"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
              {{ h.tripsCompleted }} trips completed
            </div>
            <div class="th-meta-row">
              <span class="th-since" *ngIf="h.memberSince">Since {{ formatMemberSince(h.memberSince) }}</span>
              <span class="th-profile-btn">Profile</span>
            </div>
          </div>
        </a>
      </div>

      <div class="state-card" *ngIf="loading()">
        <div class="state-icon">⏳</div>
        <h2>Loading hosts…</h2>
      </div>

      <div class="empty-state" *ngIf="!loading() && hosts().length === 0">
        <div class="empty-icon">🧭</div>
        <h2>No hosts yet</h2>
        <p>Be the first verified host on CoRoute.</p>
        <a routerLink="/host/create" class="button primary">Host a trip</a>
      </div>
    </section>
  `,
  styles: [`
    .section { padding: 32px 24px 60px; }
    .section-head { max-width: 640px; margin: 0 auto 32px; text-align: center; }
    .section-head h1 { font-family: var(--font-display); font-size: clamp(26px, 4vw, 36px); margin: 0 0 10px; }
    .section-head p { color: var(--body); margin: 0; }

    .hosts-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 20px; }

    .th-card {
      background: #fff; border-radius: 22px; overflow: hidden;
      border: 1.5px solid #eef0f4;
      display: flex; flex-direction: column;
      text-decoration: none; color: inherit;
      transition: box-shadow .18s, transform .18s;
      box-shadow: 0 2px 10px rgba(0,0,0,.05);
    }
    .th-card:hover { box-shadow: 0 8px 28px rgba(18,105,243,.13); transform: translateY(-3px); }

    .th-photo { height: 200px; position: relative; overflow: hidden; background: #eef4ff; flex-shrink: 0; }
    .th-dicebear { width: 100%; height: 100%; object-fit: cover; display: block; }
    .th-rating-badge {
      position: absolute; top: 12px; right: 12px;
      display: flex; align-items: center; gap: 4px;
      background: #fff; border-radius: 999px; padding: 5px 11px;
      font-size: 12.5px; font-weight: 800; color: #111;
      box-shadow: 0 2px 10px rgba(0,0,0,.12);
    }
    .th-new-badge {
      position: absolute; top: 12px; right: 12px;
      background: #eef4ff; color: #1269f3; border-radius: 999px; padding: 5px 11px;
      font-size: 11.5px; font-weight: 800;
      box-shadow: 0 2px 10px rgba(0,0,0,.1);
    }

    .th-info { padding: 14px 16px 16px; display: flex; flex-direction: column; gap: 4px; flex: 1; }
    .th-name-row { display: flex; align-items: center; gap: 5px; }
    .th-name { font-size: 15px; font-weight: 800; color: #111; }
    .th-verified-dot {
      width: 17px; height: 17px; border-radius: 50%; background: #1269f3;
      color: #fff; display: flex; align-items: center; justify-content: center; flex-shrink: 0;
    }
    .th-city { display: flex; align-items: center; gap: 3px; font-size: 11.5px; color: #999; }
    .th-trips-line { display: flex; align-items: center; gap: 5px; font-size: 12.5px; font-weight: 600; color: #444; margin-top: 6px; }
    .th-meta-row { display: flex; align-items: center; justify-content: space-between; margin-top: auto; padding-top: 12px; }
    .th-since { font-size: 10.5px; color: #bbb; font-weight: 600; }
    .th-profile-btn {
      font-size: 12.5px; font-weight: 800; color: #1269f3;
      border: 1.5px solid #dbe8ff; border-radius: 999px; padding: 5px 14px;
      background: #f3f8ff;
    }

    .state-card, .empty-state { max-width: 480px; margin: 60px auto; padding: 40px 32px; text-align: center; border: 1px solid var(--line); border-radius: 28px; background: #fff; }
    .state-icon, .empty-icon { font-size: 36px; margin-bottom: 14px; }
    .state-card h2, .empty-state h2 { margin: 0 0 10px; font-family: var(--font-display); font-size: 24px; }
    .empty-state p { color: var(--body); margin: 0 0 18px; }
  `]
})
export class HostsDirectoryPageComponent {
  private readonly api = inject(ApiService);
  private readonly seo = inject(SeoService);
  private readonly dicebear = new DicebearPipe();

  readonly hosts = signal<TopHost[]>([]);
  readonly loading = signal(true);

  constructor() {
    this.seo.set({
      title: 'Meet our Hosts',
      description: 'Browse verified, rated hosts running shared trips on CoRoute.',
      path: '/hosts'
    });
    this.api.getHostsDirectory().subscribe({
      next: hosts => { this.hosts.set(hosts); this.loading.set(false); },
      error: () => this.loading.set(false)
    });
  }

  avatarSrc(name: string, url?: string | null): string {
    if (url) return `${mediaBaseUrl}${url}`;
    return this.dicebear.transform(name);
  }

  formatMemberSince(ym: string): string {
    const [year, month] = ym.split('-').map(Number);
    return new Date(year, month - 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
  }
}
