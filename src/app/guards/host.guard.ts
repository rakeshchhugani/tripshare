import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const hostGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (!auth.isAuthenticated()) {
    return router.createUrlTree(['/auth']);
  }
  if (!auth.isHost()) {
    return router.createUrlTree(['/auth'], { queryParams: { upgrade: 'host' } });
  }
  return true;
};
