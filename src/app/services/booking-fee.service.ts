import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Observable, switchMap } from 'rxjs';
import { ApiService } from './api.service';

/** The one-time booking fee a traveller pays CoRoute per trip (confirms their seat after approval,
 *  and lets them message the host). The amount comes from the server; 0 means it's switched off. */
@Injectable({ providedIn: 'root' })
export class BookingFeeService {
  private readonly api = inject(ApiService);
  readonly fee = signal(0);
  readonly provider = signal('mock');
  readonly enabled = computed(() => this.fee() > 0);

  constructor() {
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return;
    this.api.getAppConfig().subscribe({
      next: (config) => {
        this.fee.set(config.bookingFee ?? 0);
        this.provider.set(config.paymentProvider ?? 'mock');
      },
      error: () => {}
    });
  }

  /** Creates an order and completes payment. Only the mock provider exists so far — a real
   *  gateway (Razorpay Checkout) replaces the second step. */
  pay(tripId: number | string): Observable<{ paid: boolean; confirmedSeat: boolean }> {
    return this.api.createBookingFeeOrder(tripId).pipe(
      switchMap((order) => this.api.mockPayBookingFee(order.orderId))
    );
  }
}
