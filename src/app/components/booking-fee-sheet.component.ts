import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BookingFeeService } from '../services/booking-fee.service';

/** Bottom sheet asking the traveller to pay the booking fee — either to confirm an approved seat
 *  ('seat') or to book up front so they can message the host ('chat'). Worded as a seat booking. */
@Component({
  selector: 'app-booking-fee-sheet',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <div class="bf-backdrop" (click)="close()"></div>
    <div class="bf-sheet" role="dialog" aria-modal="true" aria-labelledby="bf-title">
      <button type="button" class="bf-close" (click)="close()" aria-label="Close">×</button>
      <span class="bf-eyebrow">Booking fee</span>
      <h2 id="bf-title">{{ mode === 'seat' ? 'Confirm your seat' : 'Book your spot to chat with ' + hostFirstName }}</h2>
      <p class="bf-trip">{{ tripTitle }}</p>

      <div class="bf-amount">
        <span>One-time booking fee</span>
        <strong>₹{{ fees.fee() }}</strong>
      </div>

      <ul class="bf-points">
        <li *ngIf="mode === 'seat'">Confirms your seat — the group chat and host's contact unlock right away</li>
        <li *ngIf="mode === 'chat'">Message {{ hostFirstName }} now; if you're approved, your seat is confirmed instantly</li>
        <li>Paid once per trip, to CoRoute</li>
        <li>Trip costs are paid to the host directly, as agreed</li>
        <li>Refunded if the host {{ mode === 'chat' ? 'doesn\\'t approve you or ' : '' }}cancels the trip — <a routerLink="/refund-policy" (click)="close()">refund policy</a></li>
      </ul>

      <p class="bf-error" *ngIf="error()">{{ error() }}</p>
      <button type="button" class="bf-pay" [disabled]="paying()" (click)="pay()">
        <span *ngIf="paying()" class="bf-spinner"></span>
        {{ paying() ? 'Processing…' : 'Pay ₹' + fees.fee() }}
      </button>
      <p class="bf-test-note" *ngIf="fees.provider() === 'mock'">Test mode — no real money is charged.</p>
    </div>
  `,
  styles: [`
    :host { position:fixed; inset:0; z-index:1000; display:flex; align-items:flex-end; justify-content:center; }
    .bf-backdrop { position:absolute; inset:0; background:rgba(15,23,42,.45); }
    .bf-sheet { position:relative; width:min(460px, 100%); max-height:92vh; overflow:auto; box-sizing:border-box; padding:26px 22px 22px; border-radius:24px 24px 0 0; background:#fff; box-shadow:0 -10px 40px rgba(15,23,42,.18); }
    @media (min-width:640px) { :host { align-items:center; } .bf-sheet { border-radius:24px; } }
    .bf-close { position:absolute; top:12px; right:14px; border:none; background:none; font-size:26px; line-height:1; color:var(--body); cursor:pointer; }
    .bf-eyebrow { display:inline-block; margin-bottom:10px; padding:6px 11px; border-radius:999px; background:#e8faf4; color:#0b5f4b; font-size:12px; font-weight:800; }
    h2 { margin:0 0 4px; font-family:var(--font-display); font-size:22px; line-height:1.2; color:var(--ink); }
    .bf-trip { margin:0 0 16px; color:var(--body); font-size:14px; }
    .bf-amount { display:flex; justify-content:space-between; align-items:center; padding:14px 16px; border-radius:14px; background:var(--soft); color:var(--ink); font-size:14px; font-weight:700; }
    .bf-amount strong { font-size:22px; }
    .bf-points { margin:16px 0; padding-left:18px; color:var(--body); font-size:13.5px; line-height:1.6; }
    .bf-points a { color:var(--blue); font-weight:700; }
    .bf-error { margin:0 0 12px; padding:10px 12px; border-radius:10px; background:#fff0ee; color:#b24331; font-size:13px; }
    .bf-pay { width:100%; min-height:50px; border:none; border-radius:14px; background:var(--blue); color:#fff; font-size:16px; font-weight:800; font-family:inherit; cursor:pointer; }
    .bf-pay:disabled { opacity:.65; cursor:not-allowed; }
    .bf-test-note { margin:10px 0 0; text-align:center; color:#9aa4b2; font-size:12px; }
    @keyframes bf-spin { to { transform:rotate(360deg); } }
    .bf-spinner { display:inline-block; width:14px; height:14px; margin-right:8px; border:2px solid rgba(255,255,255,.35); border-top-color:#fff; border-radius:50%; animation:bf-spin .6s linear infinite; vertical-align:middle; }
  `]
})
export class BookingFeeSheetComponent {
  protected readonly fees = inject(BookingFeeService);

  @Input({ required: true }) tripId!: number;
  @Input() tripTitle = '';
  @Input() hostName = '';
  @Input() mode: 'seat' | 'chat' = 'seat';
  @Output() paid = new EventEmitter<{ confirmedSeat: boolean }>();
  @Output() closed = new EventEmitter<void>();

  readonly paying = signal(false);
  readonly error = signal('');

  get hostFirstName(): string {
    return this.hostName.split(' ')[0] || 'the host';
  }

  pay(): void {
    this.error.set('');
    this.paying.set(true);
    this.fees.pay(this.tripId).subscribe({
      next: (result) => {
        this.paying.set(false);
        this.paid.emit({ confirmedSeat: result.confirmedSeat });
      },
      error: (err) => {
        this.paying.set(false);
        // Already paid (e.g. in another tab) — treat as success so the flow can continue.
        if (err?.status === 409) {
          this.paid.emit({ confirmedSeat: false });
          return;
        }
        this.error.set(err?.error?.message || 'Payment could not be completed. Please try again.');
      }
    });
  }

  close(): void {
    if (!this.paying()) this.closed.emit();
  }
}
