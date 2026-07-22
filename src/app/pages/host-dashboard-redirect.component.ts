import { Component, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

@Component({ standalone: true, template: '' })
export class HostDashboardRedirectComponent {
  constructor() {
    const route = inject(ActivatedRoute);
    const router = inject(Router);
    const tripId = route.snapshot.queryParamMap.get('tripId');
    router.navigate(['/my-trips'], {
      replaceUrl: true,
      queryParams: { tab: 'hosting', sub: 'requests', ...(tripId ? { tripId } : {}) }
    });
  }
}
