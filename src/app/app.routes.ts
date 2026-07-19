import { Routes } from '@angular/router';
import { authGuard } from './guards/auth.guard';
import { hostGuard } from './guards/host.guard';
import { adminGuard } from './guards/admin.guard';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./pages/landing-page.component').then(m => m.LandingPageComponent) },
  { path: 'discover', loadComponent: () => import('./pages/discover-page.component').then(m => m.DiscoverPageComponent) },
  { path: 'trips/:id', loadComponent: () => import('./pages/trip-detail-page.component').then(m => m.TripDetailPageComponent) },
  { path: 'trips/:id/chat', loadComponent: () => import('./pages/chat-page.component').then(m => m.ChatPageComponent), canActivate: [authGuard] },
  { path: 'trips/:id/edit', loadComponent: () => import('./pages/edit-trip-page.component').then(m => m.EditTripPageComponent), canActivate: [hostGuard] },
  { path: 'my-trips', loadComponent: () => import('./pages/my-trips-page.component').then(m => m.MyTripsPageComponent), canActivate: [authGuard] },
  { path: 'me', loadComponent: () => import('./pages/profile-overview-page.component').then(m => m.ProfileOverviewPageComponent), canActivate: [authGuard] },
  { path: 'messages', loadComponent: () => import('./pages/messages-page.component').then(m => m.MessagesPageComponent), canActivate: [authGuard] },
  { path: 'messages/trip/:tripId', loadComponent: () => import('./pages/messages-page.component').then(m => m.MessagesPageComponent), canActivate: [authGuard] },
  { path: 'messages/:id', loadComponent: () => import('./pages/messages-page.component').then(m => m.MessagesPageComponent), canActivate: [authGuard] },
  { path: 'host/create', loadComponent: () => import('./pages/create-trip-page.component').then(m => m.CreateTripPageComponent), canActivate: [hostGuard] },
  { path: 'host/dashboard', loadComponent: () => import('./pages/host-dashboard-page.component').then(m => m.HostDashboardPageComponent), canActivate: [hostGuard] },
  { path: 'auth', loadComponent: () => import('./pages/auth-page.component').then(m => m.AuthPageComponent) },
  { path: 'profile', loadComponent: () => import('./pages/guest-profile-page.component').then(m => m.GuestProfilePageComponent) },
  { path: 'forgot-password', loadComponent: () => import('./pages/forgot-password-page.component').then(m => m.ForgotPasswordPageComponent) },
  { path: 'reset-password', loadComponent: () => import('./pages/reset-password-page.component').then(m => m.ResetPasswordPageComponent) },
  { path: 'verify-email', loadComponent: () => import('./pages/verify-email-page.component').then(m => m.VerifyEmailPageComponent) },
  { path: 'help', loadComponent: () => import('./pages/help-page.component').then(m => m.HelpPageComponent) },
  { path: 'users/:id', loadComponent: () => import('./pages/user-profile-page.component').then(m => m.UserProfilePageComponent) },
  { path: 'admin/reviews', loadComponent: () => import('./pages/admin-reviews-page.component').then(m => m.AdminReviewsPageComponent), canActivate: [adminGuard] },
  { path: '**', redirectTo: '' }
];
