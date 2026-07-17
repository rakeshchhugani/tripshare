import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ImageReview } from '../models';
import { ApiService, mediaBaseUrl } from '../services/api.service';

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <section class="container section">
      <h1>Photo review queue</h1>
      <p class="subtitle">Approve or reject profile and trip photos submitted by users.</p>

      <div class="empty-state" *ngIf="!loading() && reviews().length === 0">
        <p>No photos waiting for review. 🎉</p>
      </div>

      <div class="review-list" *ngIf="reviews().length > 0">
        <article class="review-card" *ngFor="let r of reviews()">
          <img class="review-img" [src]="imgUrl(r.imageUrl)" [alt]="r.type" />
          <div class="review-body">
            <span class="type-chip">{{ r.type === 'avatar' ? 'Profile photo' : 'Trip photo' }}</span>
            <strong>{{ r.submittedByName }}</strong>
            <span class="sub-email">{{ r.submittedByEmail }}</span>
            <span class="sub-date">Submitted {{ r.createdAt | date:'MMM d, y, h:mm a' }}</span>
          </div>
          <div class="review-actions">
            <button type="button" class="button primary small" [disabled]="busyId() === r.id" (click)="approve(r)">Approve</button>
            <input class="reason-input" type="text" placeholder="Rejection reason (optional)" [(ngModel)]="reasons[r.id]" />
            <button type="button" class="button danger-outline small" [disabled]="busyId() === r.id" (click)="reject(r)">Reject</button>
          </div>
        </article>
      </div>
    </section>
  `,
  styles: [`
    .section { padding: 32px 0 60px; }
    h1 { margin: 0 0 6px; font-family: var(--font-display); }
    .subtitle { margin: 0 0 24px; color: var(--body); }
    .empty-state { padding: 48px; text-align: center; border: 1px solid var(--line); border-radius: 20px; background: #fff; color: var(--body); }
    .review-list { display: grid; gap: 16px; }
    .review-card { display: flex; gap: 18px; align-items: center; background: #fff; border: 1px solid var(--line); border-radius: 16px; padding: 16px 18px; }
    .review-img { width: 80px; height: 80px; border-radius: 12px; object-fit: cover; flex-shrink: 0; }
    .review-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
    .type-chip { align-self: flex-start; padding: 3px 10px; border-radius: 999px; background: #eef4ff; color: #1269f3; font-size: 11px; font-weight: 800; margin-bottom: 4px; }
    .review-body strong { font-size: 14.5px; color: var(--ink); }
    .sub-email, .sub-date { font-size: 12px; color: var(--body); }
    .review-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; flex-wrap: wrap; justify-content: flex-end; max-width: 360px; }
    .reason-input { height: 36px; padding: 0 10px; border: 1px solid var(--line); border-radius: 10px; font-size: 12.5px; width: 170px; font-family: inherit; }
    .danger-outline { border: 1.5px solid #f87171; background: transparent; color: #b24331; }
    .danger-outline:hover { background: #fff0ee; }
    @media (max-width: 700px) {
      .review-card { flex-direction: column; align-items: flex-start; }
      .review-actions { max-width: none; width: 100%; }
      .reason-input { flex: 1; }
    }
  `]
})
export class AdminReviewsPageComponent {
  private readonly api = inject(ApiService);

  readonly loading = signal(true);
  readonly reviews = signal<ImageReview[]>([]);
  readonly busyId = signal<number | null>(null);
  reasons: Record<number, string> = {};

  constructor() {
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    this.api.getAdminReviews().subscribe({
      next: (rows) => {
        this.reviews.set(rows);
        this.loading.set(false);
      },
      error: () => this.loading.set(false)
    });
  }

  imgUrl(relative: string): string {
    return `${mediaBaseUrl}${relative}`;
  }

  approve(r: ImageReview): void {
    this.busyId.set(r.id);
    this.api.approveReview(r.id).subscribe({
      next: () => {
        this.reviews.update((list) => list.filter((x) => x.id !== r.id));
        this.busyId.set(null);
      },
      error: () => this.busyId.set(null)
    });
  }

  reject(r: ImageReview): void {
    this.busyId.set(r.id);
    this.api.rejectReview(r.id, this.reasons[r.id]).subscribe({
      next: () => {
        this.reviews.update((list) => list.filter((x) => x.id !== r.id));
        this.busyId.set(null);
      },
      error: () => this.busyId.set(null)
    });
  }
}
